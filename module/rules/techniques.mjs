/** SW25 class techniques — pure metadata, resource accounting and resolution plans.
 * The existing resource Items stay the source of truth (no parallel counter schema).
 * A technique's learned document is passive. Only its resolved chat card can create an effect.
 */
import { abilityMod } from "./ability-num.mjs";
import { TECHNIQUE_REGISTRY } from "../data/technique-registry.mjs";
import { usableStones, makoLimit, payPlan } from "./spell-pay.mjs";
export const SYS = "sw25-ce";
export const TECHNIQUE_CLASSES = Object.freeze({
  enhancearts: { name:"Enhancer", title:"Enhancement Techniques", color:"#426447", ring:"#a2e775", icon:"fas fa-shield-alt", caption:"MP · timed enhancements" },
  magicalsong: { name:"Bard", title:"Spellsongs & Finales", color:"#69476e", ring:"#d6a3ed", icon:"fas fa-music", caption:"Performance · Rhythm · sustaining" },
  alchemytech: { name:"Alchemist", title:"Alchemy Techniques", color:"#8e6331", ring:"#f1c55c", icon:"fas fa-flask", caption:"Material cards · rank & evocation" },
  tactics: { name:"Tactician", title:"Stratagems & Maneuvers", color:"#8d383d", ring:"#ff9b7c", icon:"fas fa-flag", caption:"Command area · Edge · progression" },
  phasearea: { name:"Geomancer", title:"Domains & Aspects", color:"#375d86", ring:"#86d6ff", icon:"fas fa-compass", caption:"Geograph · Heavenly, Earthly & Spirit Qi" },
  ridingtrick: { name:"Rider", title:"Mount & Riding Tricks", color:"#65583c", ring:"#e6cfa0", icon:"fas fa-horse", caption:"Jockey · mount · passengers" },
  infusion: { name:"Heritor", title:"Infusions & Sections", color:"#704c36", ring:"#f1a978", icon:"fas fa-dragon", caption:"Form · applicable sections" },
  essenceweave: { name:"Dark Hunter", title:"Essence Weaving", color:"#52425e", ring:"#cbb5fa", icon:"fas fa-moon", caption:"Life force · essence weaving" },
  barbarousskill: { name:"Barbarous Arts", title:"Barbarous Unique Skills", color:"#66505e", ring:"#bbb0df", icon:"fas fa-paw", caption:"Racial sections · special skills" },
});
export const TECHNIQUE_TYPES = Object.freeze(Object.keys(TECHNIQUE_CLASSES));
export const isTechnique = i => TECHNIQUE_TYPES.includes(i?.type);
const n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const whole = v => Math.max(0, Math.floor(n(v)));
const known = v => typeof v === "string" && v.trim() !== "";
export const slugOf = item => String(item?.flags?.[SYS]?.slug ?? item?.name ?? "technique").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
export const RHYTHM = [
  { key:"up", label:"Uplifting", color:"#b57b30" },
  { key:"down", label:"Calming", color:"#347b9c" },
  { key:"charm", label:"Enchanting", color:"#985c8b" },
];
export const QI = [
  { key:"ten", label:"Heavenly Qi", color:"#4c80b3" },
  { key:"chi", label:"Earthly Qi", color:"#94713e" },
  { key:"jin", label:"Spirit Qi", color:"#8668a3" },
];
export const CARD_COLORS = ["red","green","black","white","gold"];
export const RANKS = ["b","a","s","ss"];
export const rhythmSelector = notetype => ({type:"note",notetype});
export const qiSelector = lifelinetype => ({type:"lifeline",lifelinetype});
export const edgeSelector = () => ({type:"tacspower"});
export const cardSelector = (materialtype, materialrank) => ({type:"material",materialtype,materialrank});
export function selectorKey(s) { return JSON.stringify(Object.entries(s).sort(([a],[b])=>a.localeCompare(b))); }
export function resourceLabel(s) {
  if (s.type==="note") return "Rhythm (" + (RHYTHM.find(x=>x.key===s.notetype)?.label ?? s.notetype) + ")";
  if (s.type==="lifeline") return QI.find(x=>x.key===s.lifelinetype)?.label ?? "Qi";
  if (s.type==="tacspower") return "Edge";
  if (s.type==="material") return `${s.materialtype[0].toUpperCase()+s.materialtype.slice(1)} ${s.materialrank.toUpperCase()} card`;
  return "Resource";
}
export function resourceItems(items, selector) {
  return Array.from(items??[]).filter(i => i.type==="resource" && Object.entries(selector).every(([k,v])=>i.system?.resource?.[k]===v));
}
export const resourceValue = (items,s) => resourceItems(items,s).reduce((total,i)=>total+whole(i.system?.quantity),0);
/** Validate every cost, then produce updates. Never subtract from a missing or insufficient stack. */
export function resourcePlan(items, moves=[]) {
  const byKey=new Map();
  for(const m of moves) {
    const key=selectorKey(m.selector), old=byKey.get(key)??{selector:m.selector,delta:0};
    byKey.set(key,{...old,delta:old.delta+Math.trunc(n(m.delta))});
  }
  const updates=[],creates=[],lines=[];
  for (const {selector,delta} of byKey.values()) {
    if(!delta) continue;
    const rows=resourceItems(items,selector), before=resourceValue(items,selector), after=before+delta, label=resourceLabel(selector);
    if(after<0) return {ok:false,reason:`${label}: need ${-delta}, have ${before}.`,updates:[],creates:[],lines:[]};
    if(delta>0) {
      if(rows.length) updates.push({_id:rows[0].id??rows[0]._id,"system.quantity":whole(rows[0].system?.quantity)+delta});
      else if(selector.type==="material") return {ok:false,reason:`${label}: purchase or create a card item first.`,updates:[],creates:[],lines:[]};
      else creates.push({name:label,type:"resource",img:"icons/svg/aura.svg",system:{quantity:delta,resource:{...selector,isNotBattle:true}}});
    } else {
      let left=-delta;
      for(const row of rows) {
        const qty=whole(row.system?.quantity), take=Math.min(left,qty);
        if(take) updates.push({_id:row.id??row._id,"system.quantity":qty-take});
        left-=take; if(left<=0) break;
      }
    }
    lines.push(`${label}: ${before} → ${after}`);
  }
  return {ok:true,updates,creates,lines};
}
export function resourceSetPlan(items, selector, value) {
  const after=Number(value);
  if(!Number.isSafeInteger(after)||after<0) return {ok:false,reason:"Quantity must be a non-negative integer."};
  return resourcePlan(items,[{selector,delta:after-resourceValue(items,selector)}]);
}
export function parseDuration(time) {
  const t=String(time??"").toLowerCase(), rounds=t.match(/(\d+)\s*rounds?/);
  if(rounds) return {rounds:Number(rounds[1])};
  const m=t.match(/^\s*(\d+)\s*(seconds?|minutes?|hours?|days?)/);
  if(!m) return null;
  return {seconds:Number(m[1])*({s:1,m:60,h:3600,d:86400}[m[2][0]]??1)};
}
/** Only these verified native additive modifier fields are permitted by technique metadata.
 * Unsupported contextual values never become a broad passive buff.
 */
export const MODIFIER_KEYS = {
  "system.attributes.efppmod":"Defense", "system.attributes.efhitmod":"Accuracy",
  "system.attributes.efdodgemod":"Evasion", "system.attributes.efdmod":"Physical damage",
  "system.attributes.efmppmod":"Magic defense", "system.attributes.efdreduce":"Damage reduction",
  "system.effect.vitres":"Fortitude", "system.effect.mndres":"Willpower", "system.effect.init":"Initiative",
  "system.effect.mknow":"Monster knowledge", "system.effect.allck":"All named check rolls (legacy)",
  "system.effect.allsk":"Class / Adventurer standard rolls (legacy)", "system.effect.allsc":"Skill checks (incl. resistance)", "system.effect.allac":"Action checks (excl. resistance)",
  "system.effect.package.fine":"Technique package", "system.effect.package.move":"Movement package",
  "system.effect.package.obse":"Observation package", "system.effect.package.know":"Knowledge package", "system.eflootmod":"Loot roll",
  "system.attributes.move.efmovemod":"Movement", "system.hp.efhpmod":"Maximum HP",
  "system.mp.efmpmod":"Maximum MP", "system.effect.efcvalue":"Critical value",
  "system.effect.efspellcvalue":"Spell critical value", "system.cr":"Critical Ray (first physical Power roll)", "system.effect.allmgp":"Magic Power", "system.attributes.efmckall":"Spellcasting checks",
  ...Object.fromEntries(["dex","agi","str","vit","int","mnd"].flatMap(k=>[[`system.abilities.${k}.efvaluemodify`,`${k.toUpperCase()} score`],[`system.abilities.${k}.efmodify`,`${k.toUpperCase()} modifier`]])),
};
export function validChanges(changes) {
  return (Array.isArray(changes)?changes:[]).filter(c=>Object.hasOwn(MODIFIER_KEYS,String(c?.key))&&Number.isFinite(Number(c.value))&&Math.abs(Number(c.value))<=1000)
    .map(c=>({key:c.key,value:n(c.value)})).filter(c=>c.value!==0);
}
export function descriptionFor(item) {
  const s=item?.system??{}, explicit=item?.flags?.[SYS]?.technique, canonical=item?.flags?.[SYS]?.slug;
  const registered=canonical?TECHNIQUE_REGISTRY[item.type+":"+canonical]:null;
  // Old embedded canonical Critical Ray documents predate verified rank data.
  // Augment that exact legacy registry entry without changing authored homebrew.
  const m=canonical==="critical-ray"&&item.type==="alchemytech"&&explicit?.version===1&&!explicit.rankChanges&&explicit.manual==="Apply the rank-based bonus to the qualifying physical weapon power-table roll and consume when appropriate."
    ? {...explicit,rankChanges:registered.rankChanges,manual:registered.manual}
    : explicit??registered??{};
  const hasMetadata=m.version===1, type=item.type, slug=slugOf(item);
  const fallback = !!canonical && !hasMetadata && ({
    "beetleskin":{target:"self",duration:{rounds:3},changes:[{key:"system.attributes.efppmod",value:2}]},
    "gazelle-feet":{target:"self",duration:{rounds:3},changes:[{key:"system.attributes.efdodgemod",value:1}]},
    "cat-s-eyes":{target:"self",duration:{rounds:3},changes:[{key:"system.attributes.efhitmod",value:1}]},
    "cats-eyes":{target:"self",duration:{rounds:3},changes:[{key:"system.attributes.efhitmod",value:1}]},
    "morale":{target:"selected",duration:{sustained:true},changes:[{key:"system.attributes.efhitmod",value:1}]},
    "paralyze-mist":{target:"selected",duration:{rounds:6},rankChanges:Object.fromEntries(RANKS.map((r,i)=>[r,[{key:"system.attributes.efdodgemod",value:[0,-1,-2,-4][i]}]]))},
  })[canonical];
  const meta = hasMetadata ? m : fallback || {};
  let target = meta.target==="self" || type==="enhancearts" ? "self" : "selected";
  const duration = meta.duration ?? parseDuration(s.time) ?? (type==="magicalsong"&&s.type==="song"?{sustained:true}:null);
  const manual=String(meta.manual??(!hasMetadata&&!fallback?"No validated effect metadata: check the description and apply manually.":""));
  return { ...meta, hasMetadata:!!(hasMetadata||fallback), type,slug, target,duration,manual,changes:validChanges(meta.changes) };
}
const isFixedCost = v => /^\s*\d+(?:\s*(?:MP|HP))?\s*$/i.test(String(v??""));
const costValue = v => isFixedCost(v)?whole(String(v).match(/\d+/)?.[0]):0;
export function hpFormula(v) {
  const s=String(v??"").trim().toLowerCase().replace(/\s*hp$/,"");
  // 1d = 1d6; 2d(9) is a dice cost with maximum 9 (handled explicitly by cappedHpCost).
  const m=s.match(/^(\d{1,2})d(?:6)?(?:\((\d{1,3})\))?$/);
  return m ? {formula:`${Number(m[1])}d6`, cap:m[2]?Number(m[2]):null} : null;
}
export function cappedHpCost(roll, formula) {
  const value=whole(roll);
  return formula?.cap!=null?Math.min(value,whole(formula.cap)):value;
}
export function techniqueClassLevel(items,name) {
  return Array.from(items??[]).filter(i=>i.type==="skill"&&String(i.name).toLowerCase()===String(name).toLowerCase()).reduce((max,i)=>Math.max(max,whole(i.system?.skilllevel)),0);
}
/** Imported healing/MP Finales sometimes omit native power fields. Use the same
 * Bard class and ability calculation as Item preparation, including dedicated
 * skill and the Bard-specific power modifier, when the prepared base is absent. */
export function bardicPower(actor,item) {
  const s=item.system??{}, bard=Array.from(actor.items??[]).find(i=>i.type==="skill"&&String(i.name).toLowerCase()==="bard");
  if(s.powerskill==="Bard"&&s.powerabi==="mnd"&&Number.isFinite(Number(s.powerbase)))return Number(s.powerbase);
  const level=techniqueClassLevel(actor.items,"Bard");
  return level+abilityMod(actor.system,"mnd",bard?.system?.dedicated?2:0)+n(s.powermod)+n(actor.system?.attributes?.efmspwmod);
}
export function techniqueState(raw={}) {
  return { ...raw, rounds:{...(raw.rounds??{})}, daily:{...(raw.daily??{})}, tactics:raw.tactics??null, sustained:raw.sustained??null, aspects:{...(raw.aspects??{})}, geograph:raw.geograph??null, mounted:raw.mounted??null, transformed:!!raw.transformed };
}
export function dayKey(worldTime=0) { return Math.floor(n(worldTime)/86400); }
export function turnKey(combat={}) { return combat?.id? `${combat.id}:${combat.round}:${combat.turn}` : ""; }
export function roundKey(combat={}) { return combat?.id? `${combat.id}:${combat.round}` : ""; }
export function isDailyUsed(state,slug,day) { return state?.daily?.[slug] === day; }
export function resolveOptions(item, state, items) {
  const s=item.system??{}, meta=descriptionFor(item), rawHp=s.hpcost??s.basehpcost,rawMp=s.mpcost??s.basempcost,hp=hpFormula(rawHp);
  const rank=s.type==="song"?null:"a";
  return {
    itemType:item.type,
    mp:costValue(rawMp), hp:costValue(rawHp), hpRoll:hp,
    unknownCost:(String(rawMp??"").trim()!==""&&!isFixedCost(rawMp))||(String(rawHp??"").trim()!==""&&!hp&&!isFixedCost(rawHp)),
    rank:item.type==="alchemytech"?rank:null,
    canMajor:item.type==="alchemytech"||!!s.main,
    canMinor:!!s.aux,
    canPrep:!!s.prep,
    // Rank uses known native item numeric fields; material colors are counts per invocation.
    cards:Object.fromEntries(CARD_COLORS.filter(c=>whole(s[c])>0).map(c=>[c,whole(s[c])])),
    qi:item.type==="phasearea"?{selector:qiSelector(s.type),min:whole(s.mincost),max:whole(s.maxcost)}:null,
    state, meta
  };
}
/** Major Essence Weaving uses the same two dice for Mental Power and HP cost
 * (Abyss Breaker p.29). Legacy imported major items lack checkskill/checkabi;
 * derive using the same class and prepared ability/rule modifiers as the native check. */
export function techniqueCheck(item,options={},actor=null) {
  const s=item.system??{};
  if(item.type==="essenceweave"&&s.main){
    const skill=Array.from(actor?.items??[]).find(x=>x.type==="skill"&&String(x.name).toLowerCase()==="dark hunter");
    const cfg=s.checkskill==="Dark Hunter"&&s.checkabi==="mnd";
    const actorData=actor?.system??{};
    const addCheck=s.applycheck==="-"||s.applycheck===false;
    const base=cfg?n(s.checkbase):techniqueClassLevel(actor?.items,"Dark Hunter")+abilityMod(actorData,"mnd",skill?.system?.dedicated?2:0)+n(s.checkmod)+n(actorData.attributes?.efewckmod)+(addCheck?n(actorData.effect?.allsc)+n(actorData.effect?.allac):0);
    return {formula:`2d6 ${base<0?"-":"+"} ${Math.abs(base)}`,base,name:"Mental Power",hpFromCheck:true};
  }
  const dispel=item.type==="alchemytech"&&item.flags?.[SYS]?.slug==="dispel-needle";
  const rank=String(options.rank??"").toLowerCase();
  const minorNeedle=dispel&&options.action==="minor";
  if(minorNeedle&&rank==="s")return {fixed:2,name:"Evocation (fixed success value)"};
  if(item.type==="magicalsong" || (item.type==="alchemytech"&&(options.action==="major"||minorNeedle&&rank==="ss")) || (item.type==="essenceweave"&&s.usedice&&known(s.checkskill))) {
    if(!known(s.checkskill)&&item.type!=="magicalsong")return null;
    const fallbackBard=item.type==="magicalsong"&&!known(s.checkskill);
    const bd=Array.from(actor?.items??[]).find(i=>i.type==="skill"&&String(i.name).toLowerCase()==="bard");
    const derived=fallbackBard?techniqueClassLevel(actor?.items,"Bard")+abilityMod(actor?.system??{},"mnd",bd?.system?.dedicated?2:0)+n(s.checkmod)+n(actor?.system?.attributes?.efmsckmod):n(s.checkbase);
    const base=derived+(dispel&&options.action==="major"?(rank==="ss"?4:rank==="s"?2:0):0);
    const formula=known(s.checkformula)?s.checkformula:"2d6";
    return {formula:`${formula} ${base<0?"-":"+"} ${Math.abs(base)}`,base,name:item.type==="magicalsong"?"Performance":item.type==="alchemytech"?"Evocation":"Technique check"};
  }
  return null;
}

export function resolutionPlan({actor={},item,options={},check=null,hpRoll=null,worldTime=0,combat=null}={}) {
  const s=item.system??{}, meta=descriptionFor(item), type=item.type, state=techniqueState(actor.flags?.[SYS]?.techniqueState);
  const items=Array.from(actor.items??[]), sys=actor.system??{}, opt=resolveOptions(item,state,items);
  const moves=[], lines=[], warnings=[], patch={}, day=dayKey(worldTime);
  const fail=reason=>({ok:false,reason});
  const move=(selector,delta)=>{if(delta) moves.push({selector,delta});};
  if(opt.unknownCost)return fail("This item has a nonstandard HP/MP cost. Resolve and record the actual payment manually; it cannot be treated as free.");
  if(meta.daily && isDailyUsed(state,meta.slug,day)) return fail("This technique has already been used today.");
  if(meta.oncePerRound&&combat?.id&&state.rounds[meta.slug]===roundKey(combat)) return fail("Already used this round.");
  if(meta.duration?.condition==="mounted"&&!state.mounted) return fail("Confirm that the character is mounted first.");
  if(meta.duration?.condition==="transformed"&&!state.transformed) return fail("Confirm the eligible transformed form first.");
  if(type==="tactics"&&!combat?.id&&!options.override) return fail("Stratagems and maneuvers require combat. GM override may be used for a special case.");
  if(type==="phasearea"&&combat?.id&&state.rounds.aspect===turnKey(combat)&&!options.override) return fail("An Aspect was already registered this turn.");
  if(type==="alchemytech"&&combat?.id&&!options.override){
    if(options.action==="prep"&&state.rounds.alchemyPrep===combat.id)return fail("A preparation Evocation was already resolved for this encounter.");
    if(options.action!=="prep"&&state.rounds.alchemy===turnKey(combat))return fail("An Evocation was already resolved this turn.");
  }
  if(type==="phasearea"&&!state.geograph&&!options.override) return fail("Deploy a Geograph and enter its Qi caps first.");
  if(type==="enhancearts"&&opt.mp===0 && !options.override) return fail("The technique lacks a valid MP cost. Review the item first.");
  const expectedCheck=techniqueCheck(item,options,actor);
  if(expectedCheck&&check==null)return fail(`${expectedCheck.name} must be rolled first.`);
  if(expectedCheck?.hpFromCheck&&opt.hpRoll){
    if(!check.failed&&(!Number.isInteger(check.natural)||check.natural<2||check.natural>12))return fail("Major Essence Weaving requires the natural 2d6 from the Mental Power check.");
    hpRoll=check.failed?0:check.natural;
  }
  const mp=opt.mp, hp=opt.hp + (opt.hpRoll?cappedHpCost(hpRoll,{...opt.hpRoll,cap:whole(s.maxhpcost)||opt.hpRoll.cap}):0);
  let payment=null;
  if(opt.hpRoll&&hpRoll==null) return fail("HP cost must be rolled first.");
  if(mp>0) {
    const stones=usableStones(items).filter(i=>(options.stones??[]).includes(i.id));
    payment=payPlan({cost:mp,mp:n(sys.mp?.value),mpMax:sys.mp?.max,stones,limit:makoLimit(sys._rules?.active)});
    if(payment.unpaid) return fail(`Need ${mp} MP; ${payment.unpaid} unpaid.`);
    if(payment.fromMP){patch["system.mp.value"]=payment.mpAfter;lines.push(`MP: ${payment.mpBefore} → ${payment.mpAfter}`);}
    for(const stone of payment.stones) lines.push(`${stone.name}: ${stone.before} → ${stone.after}`);
  }
  if(hp>0) { patch["system.hp.value"]=n(sys.hp?.value)-hp; lines.push(`HP: ${n(sys.hp?.value)} → ${patch["system.hp.value"]}`); if(patch["system.hp.value"]<=0) warnings.push("HP at or below zero. Adjudicate unconsciousness/death check."); }
  const failed=!!check?.failed;
  let sustained=null,rank=null,qi=0,step=state.tactics,pendingEdge=0,songCondition=true;
  if(type==="magicalsong") {
    for(const {key} of RHYTHM){
      const selector=rhythmSelector(key),have=resourceValue(items,selector);
      if(have<whole(s[key+"cond"])){
        if(s.type!=="song")return fail(`Requires ${whole(s[key+"cond"])} ${resourceLabel(selector)} first.`);
        songCondition=false;warnings.push(`Insufficient ${resourceLabel(selector)} for the effect. Song still generates Rhythm on a successful performance.`);
      }
      if(s.type==="final") move(selector,-whole(s[key+"cost"]));
      else if(s.type==="song"&&!failed) {
        const threshold=whole(s.singpoint);
        move(selector,whole(s[key+"get"])+(threshold>0&&(check?.natural===12||n(check?.total)>=threshold)?whole(s[key+"add"]):0));
      }
    }
    if(s.type==="song"&&!failed) sustained={slug:meta.slug,itemId:item.id??item._id,turn:turnKey(combat??{}),round:roundKey(combat??{})};
    if(!failed&&s.type==="song"&&whole(s.singpoint)>0) lines.push((check?.natural===12||n(check?.total)>=whole(s.singpoint))?"Flourish threshold reached.":"Flourish threshold not reached.");
    if(s.type==="song"||s.type==="final") { state.sustained=sustained; state.lastBardAction={type:s.type,playing:s.type==="song",turn:turnKey(combat??{})}; }
  }
  if(type==="alchemytech") {
    rank=String(options.rank??"").toLowerCase();
    if(!RANKS.includes(rank)) return fail("Choose a material card rank.");
    if(!Object.keys(opt.cards).length&&!options.override) return fail("This Evocation has no structured material card costs. Resolve manually.");
    if(!["major","minor","prep"].includes(options.action)) return fail("Choose a Major, Minor or Preparation Action.");
    if(options.action==="minor"&&!opt.canMinor) return fail("This Evocation cannot use a Minor Action.");
    if(options.action==="prep"&&!opt.canPrep)return fail("This Evocation does not have Preparation timing.");
    if(!expectedCheck&&["minor","prep"].includes(options.action))lines.push("Evoked automatically · No Evocation check required.");
    if(options.action==="prep")warnings.push("Confirm the preparation phase and its one-Evocation limit (Epic Treasury pp. 178–179).");
    for(const [color,count] of Object.entries(opt.cards)) move(cardSelector(color,rank),-count);
    if(combat?.id){if(options.action==="prep")state.rounds.alchemyPrep=combat.id;else state.rounds.alchemy=turnKey(combat);}
  }
  if(type==="tactics") {
    const rank=whole(s.rank), line=String(s.line??"");
    if(s.type==="drum") {
      if(state.rounds.stratagem && state.rounds.stratagem===roundKey(combat??{})&&!options.override) return fail("A stratagem was already used this round.");
      const consecutive=step?.combatId===combat?.id&&whole(step?.round)===whole(combat?.round)-1;
      let maxRank=1;
      if(consecutive){
        const prior=whole(step.rank);
        if(step.line==="inspire"||step.line===line)maxRank=prior+1;
        else if(line==="inspire")maxRank=prior;
        else maxRank=Math.max(1,prior-1);
      }
      if(rank>maxRank&&!options.override)return fail(`Rank ${rank} unavailable; maximum ${maxRank} in this line this round.`);
      state.pendingTactics={rank,line,slug:meta.slug,round:combat?.round??null,combatId:combat?.id??null,roundKey:roundKey(combat??{})};
      state.rounds.stratagem=roundKey(combat??{});
      if(rank>1) warnings.push("Verify route-specific prerequisites, rank and command area before applying.");
    }else{
      if(combat?.id&&state.rounds.maneuver===roundKey(combat)&&!options.override)return fail("A maneuver was already used this round.");
      if(combat?.id)state.rounds.maneuver=roundKey(combat);
    }
    if(resourceValue(items,edgeSelector())<whole(s.cost)) return fail(`Need ${whole(s.cost)} Edge.`);
    pendingEdge=whole(s.get);move(edgeSelector(),-whole(s.cost));
    if(pendingEdge)lines.push(`Gain ${pendingEdge} Edge after confirming at least one eligible recipient.`);
  }
  if(type==="phasearea"){
    qi=Number(options.qi);
    if(!QI.some(x=>x.key===s.type)||!Number.isSafeInteger(qi)||qi<opt.qi.min||qi>opt.qi.max||qi<1) return fail("Choose a valid Qi expenditure.");
    move(qiSelector(s.type),-qi);
    if(combat?.id)state.rounds.aspect=turnKey(combat);
    warnings.push("Target is randomly determined under the Aspect rules. Confirm eligible targets.");
  }
  if(type==="ridingtrick") warnings.push("Confirm mount's minimum Rider level, type, selected passengers/sections and timing.");
  if(type==="infusion") warnings.push("Confirm race, form, eligible section(s) and prerequisites. Section data is not changed automatically.");
  if(type==="essenceweave") warnings.push("Confirm prerequisites, HP cost and action timing.");
  if(meta.daily) state.daily[meta.slug]=day;
  if(meta.oncePerRound&&combat?.id) state.rounds[meta.slug]=roundKey(combat);
  const resources=resourcePlan(items,moves);
  if(!resources.ok) return fail(resources.reason);
  // A failed check spends declared costs but does not apply a successful effect.
  let changes=meta.changes;
  if(meta.rankChanges && rank) changes=validChanges(meta.rankChanges[rank]);
  if(qi&&Array.isArray(meta.qiChanges)) changes=[...changes,...validChanges(meta.qiChanges.map(c=>({key:c.key,value:n(c.perQi)*qi})))];
  const instant= { ...(meta.instant??{}), ...(rank ? meta.rankInstant?.[rank]??{} : {}) };
  const hpHeal=whole(instant.hp)+whole(instant.hpPerQi)*qi+(instant.healPerClass?techniqueClassLevel(items,instant.healPerClass):0);
  const mpDelta=Math.trunc(n(instant.mp)+n(instant.mpPerQi)*qi), mpHeal=Math.max(0,mpDelta), mpDrain=Math.max(0,-mpDelta);
  const damage=whole(instant.damage)+whole(instant.damagePerQi)*qi;
  const result={failed,rank,qi,changes:failed?[]:changes,instant:failed?{}:{hp:hpHeal,mp:mpHeal,mpDrain,damage,mpCapFraction:Number(instant.mpCapFraction)||null},
    duration:meta.duration,target:meta.target,targetMax:whole(meta.targetMax)||null,manual:meta.manual,condition:meta.duration?.condition??null,
    resistance:typeof s.resist==="string"&&s.resist?s.resist:s.resistinfo?.result??"",allowEffect:!failed&&songCondition&&!!meta.hasMetadata,check,action:options.action??null,stackGroup:meta.stackGroup??meta.slug,powerResult:meta.powerResult??null,pendingEdge,pendingTactics:type==="tactics"&&s.type==="drum"?state.pendingTactics:null,noEffect:!!(rank&&meta.rankChanges?.[rank]&&changes.length===0&&!meta.rankInstant?.[rank]&&!meta.instant)};
  if(type==="alchemytech"&&item.flags?.[SYS]?.slug==="dispel-needle"&&options.action==="minor"&&rank==="a"){
    result.allowEffect=false;result.noEffect=true;warnings.push("A-rank Minor Dispel Needle cannot remove an effect (Epic Treasury pp. 178–179).");
  }
  if(type==="alchemytech" || type==="magicalsong") warnings.push("Review each target's resistance, eligibility and timing before applying. No automatic success assumption.");
  if(meta.manual) warnings.push(meta.manual);
  if(failed) warnings.push("Automatic check failure: costs paid; successful effects not applied.");
  if(type==="phasearea") state.aspects[meta.slug]={slug:meta.slug,itemId:item.id??item._id,qi,daily:!!meta.daily,result};
  return {ok:true,patch,resources,state,result,payment,lines:[...lines,...resources.lines],warnings};
}

export function effectiveOptions(item,state={}) {
  return {
    raw:techniqueState(state), kind:TECHNIQUE_CLASSES[item.type], meta:descriptionFor(item),
    opts:resolveOptions(item,state),
  };
}
export function expiryFor(duration, combat, worldTime) {
  let seconds=whole(duration?.seconds)||(whole(duration?.rounds)*10);
  const d={};
  if(seconds) d.seconds=seconds;
  if(combat?.id&&whole(duration?.rounds)) {d.rounds=whole(duration.rounds);d.combat=combat.id;d.startRound=Number(combat.round)||0;d.startTurn=Number(combat.turn)||0;delete d.seconds;}
  if(seconds&&!combat?.id) d.startTime=n(worldTime);
  return {duration:d,expiresAt:seconds?n(worldTime)+seconds:null,combatId:n(combat?.round)>0?combat?.id:null,startRound:combat?.round??null,startTurn:combat?.turn??null,rounds:whole(duration?.rounds)||null,sustained:!!duration?.sustained,condition:duration?.condition??null};
}
export function effectExpired(meta={},now={}) {
  if(meta.sustained||meta.condition) return false;
  if(meta.combatId&&meta.combatId===now.combat?.id&&meta.rounds&&meta.startRound!=null){
    const end=n(meta.startRound)+meta.rounds, r=n(now.combat.round);
    return r>end || (r===end&&n(now.combat.turn)>=n(meta.startTurn));
  }
  return meta.expiresAt!=null&&Math.max(n(now.worldTime),n(meta.virtualTimeFloor))>=meta.expiresAt;
}
export function resetPreview(actor, scope) {
  const items=Array.from(actor.items??[]), state=techniqueState(actor.flags?.[SYS]?.techniqueState), selectors=[];
  if(scope==="battle"||scope==="sleep"||scope==="rhythm") selectors.push(...RHYTHM.map(x=>rhythmSelector(x.key)));
  if(scope==="battle"||scope==="sleep"||scope==="edge") selectors.push(edgeSelector());
  if(scope==="qi"||scope==="sleep") selectors.push(...QI.map(x=>qiSelector(x.key)));
  const moves=selectors.map(selector=>({selector,delta:-resourceValue(items,selector)}));
  const resources=resourcePlan(items,moves);
  if(["battle","sleep","rhythm"].includes(scope)) state.sustained=null;
  if(["battle","sleep","edge"].includes(scope)) state.tactics=null;
  if(scope==="battle"||scope==="sleep") state.rounds={};
  if(scope==="qi"||scope==="sleep"){state.geograph=null;state.aspects={};}
  if(["battle","sleep","rhythm"].includes(scope))state.lastBardAction=null;
  if(scope==="day") state.daily={};
  const changes=[];
  if(scope==="battle") changes.push("End sustained song and clear stratagem progression; retain Qi unless the Geograph closes.");
  if(scope==="sleep") changes.push("End active performance, close Geograph and clear temporary class counters; daily uses are not refreshed by sleep alone.");
  if(scope==="day") changes.push("Clear daily technique uses (GM-confirmed new game day).");
  if(scope==="rhythm") changes.push("Stop sustained song.");
  if(scope==="qi") changes.push("Close Geograph and release collected Qi.");
  return {resources,state,lines:[...resources.lines,...changes]};
}
