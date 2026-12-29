/** Active feat declaration budget and action matching (RAW, CR I pp182–183, CR III p205,
 * BM pp18–19, 31,43). A pending declaration is distinct from a reference post.
 */
import {featSlug,isBonusFeat,featFlags,activeBonusGrant,activeAutoGrant,itemId,classLevel,classSlug} from "./feat-progression.mjs";
import {declareSlugsFor} from "./ability-use.mjs";
const warrior=["fighter","grappler","fencer","battle-dancer","marksman"];
const knownUse={
 "power-strike-ii":["fighter","grappler","battle-dancer"],"power-strike-iii":["fighter"],
 "lethal-strike-iii":["fencer","battle-dancer"],"cleave-i":["fighter","battle-dancer"],"cleave-ii":["fighter","battle-dancer"],
 "repeated-strike-i":["fighter","fencer","battle-dancer"],"repeated-strike-ii":["fighter","fencer","battle-dancer"],
 "taunting-strike-ii":["fencer","battle-dancer"],"armor-piercer-i":["grappler"],"armor-piercer-ii":["grappler"],
 "infight-i":["grappler"],"infight-ii":["grappler"],"nerve-strike":["grappler","battle-dancer"],"mirage-arrow":["marksman"]
};
const norm=v=>String(v??"").toLowerCase().trim().replace(/\s+/g,"-");
export function declarationKind(item){
 const s=item?.system??{},d=featFlags(item).data??{},app=String(s.app||d.application||"").toLowerCase(),key=featSlug(item);
 if(/1 round|10 seconds/.test(app))return "round";
 if(/spell cast|spellcasting/.test(app)||/^violentcast|^critical-cast|^double-cast|^metamagic|^magic-convergence/.test(key))return "spell";
 if(/evasion check/.test(app))return "evasion";
 if(/attack/.test(app)||/^(aimed-attack|lethal-strike|power-strike|decoy-attack|taunting-strike|cleave|repeated-strike|mana-strike|armor-piercer|tail-swing|nerve-strike|mirage-arrow)/.test(key))return "attack";
 return "manual"; // other classes and homebrew: no undocumented automation
}
export function declarationSpec(item){
 const s=item?.system??{},d=featFlags(item).data??{},key=featSlug(item),app=String(s.app||d.application||"").toLowerCase(),use=String(s.use||d.use||"").toLowerCase();
 return {id:itemId(item),slug:key,name:item.name,slugs:declareSlugsFor(item),kind:declarationKind(item),classes:isBonusFeat(item)?["battle-dancer"]:(knownUse[key]??[]),wizard:/wizard.type/.test(use),melee:/melee/.test(app)||/^(lethal-strike|power-strike|mana-strike|decoy-attack|cleave|repeated-strike|armor-piercer|tail-swing|nerve-strike)/.test(key),twoHand:/2h/.test(use)||/^(repeated-strike|cleave)/.test(key)||key==="power-strike-iii",ranged:/ranged attack/.test(app),bonus:isBonusFeat(item)};
}
export function declarationModes(items=[]){
 const all=[...items],adv=Math.max(0,...all.filter(i=>i.type==="skill").map(classLevel)),enabled=i=>{
  if(i.type!=="combatability"||!["slot","auto","bonus"].includes(i.system?.featSource)||!activeAutoGrant(i,all)||!activeBonusGrant(i,all)||i.system?.featSource==="slot"&&Number(i.system.featLevel)>adv)return false;
  const slug=featSlug(i);if(/^ever-changing-/.test(slug))return all.some(c=>c.type==="skill"&&["grappler","fencer","battle-dancer"].includes(classSlug(c))&&classLevel(c)>=(slug.endsWith("-ii")?13:5));return true;
 };
 const keys=all.filter(enabled).map(featSlug),out=[{id:"standard",label:"Standard (1)",limit:1}];
 if(keys.includes("battle-master"))out.push({id:"battle-master",label:"Battle Master (2)",limit:2});
 if(keys.includes("rune-master"))out.push({id:"rune-master",label:"Rune Master (2; one Wizard-type feat)",limit:2,wizard:true});
 if(keys.includes("ever-changing-ii"))out.push({id:"ever-changing-ii",label:"Ever-Changing II (3; fighter-class scope)",limit:3,scope:["grappler","fencer","battle-dancer"]});
 else if(keys.includes("ever-changing-i"))out.push({id:"ever-changing-i",label:"Ever-Changing I (2; restricted classes)",limit:2,scope:["grappler","fencer","battle-dancer"]});
 return out;
}
export const declarationRecord=raw=>({active:[...new Set(raw?.active??[])],lingering:[...new Set(raw?.lingering??[])],pending:Array.isArray(raw?.pending)?raw.pending:[],spent:Array.isArray(raw?.spent)?raw.spent:[],mode:raw?.mode??null,round:Array.isArray(raw?.round)?raw.round:[],riskCounts:{...(raw?.riskCounts??{})}});
const unique=a=>[...new Set(a)];
const has=(a,b)=>a.some(x=>b.includes(x));
const nextState=s=>({...s,active:unique([...s.pending.flatMap(p=>p.slugs),...s.round.flatMap(p=>p.slugs)])});
export function matchesDeclaration(spec,{kind,className,category,usage}={}){
 if(spec.kind!==kind)return false;
 if(spec.classes.length&&!spec.classes.includes(norm(className)))return false;
 const ranged=["bow","crossbow","gun","throw","thrown"].includes(norm(category));
 if(spec.melee&&ranged||spec.ranged&&!ranged||spec.twoHand&&!String(usage??"").toUpperCase().startsWith("2H"))return false;
 return true;
}
export function queueDeclaration(raw,spec,{mode,items=[]}={}){
 const s=declarationRecord(raw),modes=declarationModes(items);
 const chosen=modes.find(m=>m.id===(s.mode??mode))??modes[0];
 if(!spec.slugs.length)return {ok:false,reason:"Not a declared feat."};
 if(s.pending.some(p=>p.id===spec.id)||s.round.some(p=>p.id===spec.id))return {ok:false,reason:"This feat is already declared."};
 const used=[...s.pending,...s.spent];
 if(used.length>=chosen.limit)return {ok:false,reason:"No active feat declarations remaining this turn."};
 if(chosen.wizard&&used.some(p=>p.id===spec.id))return {ok:false,reason:"Rune Master cannot repeat the same declared feat this turn."};
 if(chosen.wizard&&used.length===1&&!spec.wizard&&!used[0].wizard)return {ok:false,reason:"One Rune Master declaration must be a Wizard-type feat."};
 s.mode=chosen.id;
 if(spec.kind==="round"){s.round.push(spec);s.spent.push(spec);for(const k of spec.slugs)s.riskCounts[k]=(Number(s.riskCounts[k])||0)+1;s.lingering=unique([...s.lingering,...spec.slugs]);}
 else s.pending.push(spec);
 return {ok:true,state:nextState(s)};
}
export function cancelDeclaration(raw,slugs){
 const s=declarationRecord(raw);
 if(s.round.some(p=>has(p.slugs,slugs)))return {ok:false,reason:"This round-duration feat is already active; it expires on your next turn."};
 s.pending=s.pending.filter(p=>!has(p.slugs,slugs));s.active=s.active.filter(x=>!slugs.includes(x));
 return {ok:true,state:nextState(s)};
}
/** Snapshot only eligible pending feats for one action, then after it actually rolls consume.
 * A second Ever-Changing declaration is available only through its class scope.
 */
export function eligibleDeclarations(raw,action,items=[]){
 const s=declarationRecord(raw),mode=declarationModes(items).find(m=>m.id===s.mode),out=[];
 for(const p of s.pending){
  if(!matchesDeclaration(p,action))continue;
  const used=s.spent.length+out.length;
  if(used>0&&mode?.scope&&!mode.scope.includes(norm(action.className)))continue;
  out.push(p);
 }
 return out;
}
export function commitDeclarations(raw,records){
 const s=declarationRecord(raw),ids=new Set(records.map(r=>r.id)),used=s.pending.filter(p=>ids.has(p.id));
 s.pending=s.pending.filter(p=>!ids.has(p.id));s.spent.push(...used);
 for(const p of used)for(const slug of p.slugs)s.riskCounts[slug]=(Number(s.riskCounts[slug])||0)+1;
 s.lingering=unique([...s.lingering,...used.flatMap(p=>p.slugs)]);
 return nextState(s);
}
export const resetDeclarationTurn=(raw={})=>({active:[],lingering:[],pending:[],spent:[],mode:null,round:[],riskCounts:Object.fromEntries(Object.keys(raw.riskCounts??{}).map(k=>[k,0]))});

/** Only verified spell-specific feat modifiers. Unsupported spell feat effects stay
 * manual and never receive an invented numeric bonus. Snapshot at the actual casting check. */
export function spellFeatModifiers(raw,items,card){
 const candidates=eligibleDeclarations(raw,{kind:"spell"},items),records=[],checkParts=[],criticalParts=[];
 const instantDamage=!!card.powerPt&&!card.info?.heal&&/^instant$/i.test(String(card.info?.duration??"").trim());
 let powerPt=card.powerPt?[...card.powerPt]:null,halfCritical=false;
 for(const r of candidates){
   const key=r.slug??featSlug([...items].find(i=>itemId(i)===r.id));
   if(/^violentcast-(i|ii)$/.test(key)){
     if(!instantDamage)continue;
     checkParts.push({label:r.name,value:key.endsWith("-ii")?3:2});records.push(r);
   }else if(/^critical-cast-(i|ii)$/.test(key)){
     if(!powerPt||card.info?.heal||Number(powerPt[1])>12)continue;
     const before=Number(powerPt[1]);powerPt[1]=Math.max(8,before-1);
     criticalParts.push({label:r.name,value:powerPt[1]-before});halfCritical=key.endsWith("-ii");records.push(r);
   }
 }
 return {records,checkParts,criticalParts,powerPt,halfCritical};
}
export function spellHalfAmount(card,power){
 const total=card.halfCritical?power.powerResult:(power.firstTotal??power.powerResult);
 return Math.ceil(Number(total)/2);
}
