/** Read-only presentation state shared by classic and compact sheets. This never edits
 * documents or substitutes preview calculations for the system's actual prepared totals. */
import * as CR from "../rules/character-rules.mjs";
import { raceLevelOf } from "../rules/race.mjs";
import { nativeActivationLabel, spellActivation } from "../rules/spell-activation.mjs";
import { resistLabel } from "../rules/resist-label.mjs";
import { TECHNIQUE_TYPES } from "../rules/techniques.mjs";
import { describeChange, durationText } from "../rules/modifier-ledger.mjs";
import { readEffectClock } from "../rules/effect-clock.mjs";
const SYS="sw25-ce", n=x=>Number.isFinite(Number(x))?Number(x):0, signed=x=>x>0?`+${x}`:x<0?`−${Math.abs(x)}`:"±0";
const get=(o,k)=>k.split(".").reduce((a,b)=>a?.[b],o);
const AB=["dex","agi","str","vit","int","mnd"];
const spellSchools=["sc","cn","wz","pr","mt","fr","dr","dm","ab","bm"];
export function featureAvailability(item, items=[], advLevel=null) {
  const adv=advLevel==null?CR.classTotals(items).advLevel:n(advLevel),s=item?.system??{}, flags=item?.flags?.[SYS]??{};
  const raceLinked=!!(flags.raceLevel||flags.fromRace);
  if (raceLevelOf(item)>Math.max(1,adv)) return {eligible:false,reason:`Unlocks at Adventurer Lv. ${raceLevelOf(item)}`};
  if(item?.type==="combatability"&&!raceLinked) {
    if(s.featSource==="slot"&&n(s.featLevel)>adv)return {eligible:false,reason:`Feat slot unlocks at Adventurer Lv. ${s.featLevel}`};
    if(!["slot","auto","bonus"].includes(s.featSource))return {eligible:false,reason:"Assign to an active feat slot first"};
    const req=CR.featPrerequisiteStatus?.(item,items,{advLevel:adv});
    if(req?.eligible===false)return {eligible:false,reason:req.reason||"Prerequisites not met"};
  }
  return {eligible:true,reason:null};
}
export function itemTiming(item) {
  const s=item?.system??{};
  if(item?.type==="spell") {
    const a=spellActivation(item);
    const short=m=>({major:"Major",minor:"Minor",preparation:m.label==="Combat Preparation"?"Prep":m.label})[m.id]??m.label;
    return {label:[...new Set(a.modes.filter(m=>m.id!=="special-auto").map(short))].join(" / "),checkHint:a.modes.every(m=>m.check)?"Cast roll":a.modes.every(m=>!m.check)?"No roll":"Roll by timing",
      tip:a.modes.map(m=>m.label+" — "+(m.check?"Casting check required":"No casting check required")).join("; ")+(a.preparation?"; preparation time: "+a.preparation:"")};
  }
  const native=nativeActivationLabel(item);
  const missing=/review timing|timing unspecified/i.test(native)||native==="—";
  const label=missing?(item?.type==="magicalsong"?"Major":"Unspecified"):native.replaceAll("Major Action","Major").replaceAll("Minor Action","Minor").replaceAll("Combat Preparation","Prep");
  let check=item?.type==="magicalsong"?"Performance check required":item?.type==="alchemytech"?"Major: Evocation check; Minor/Prep: see rank and technique":s.usedice?"Check as described":"No automatic roll";
  if(missing&&item?.type!=="magicalsong")check="No timing is configured. Read the description or confirm timing with the GM (not a game action type).";
  return {label,checkHint:missing&&item?.type!=="magicalsong"?"Read details":item?.type==="magicalsong"?"Performance roll":item?.type==="alchemytech"?"Roll by timing":s.usedice?"Check required":"",tip:`${label} · ${check}`};
}
const RESIST_EN={"SW25.Item.Decide":"Can't","SW25.Item.Any":"Optional","SW25.Item.None":"N/A","SW25.Item.Disappear":"Negated","SW25.Item.Halving":"Half","SW25.Item.Shortening":"Temporary","SW25.Resist.Check.Vitres":"Fortitude","SW25.Resist.Check.Mndres":"Willpower","SW25.Resist.Check.Dodge":"Evasion"};
export function readableResistance(item) {
  const s=item?.system??{},d=item?.flags?.[SYS]?.data??{};
  const loc=k=>globalThis.game?.i18n?.has?.(k)?game.i18n.localize(k):RESIST_EN[k]??k;
  const r=String(s.resistname??"").trim();
  return (r&&r!=="-"&&r!=="—"?r:resistLabel(s.resist||d.resistance||d.resist,loc))||"—";
}
const activeEffects=actor=>Array.from(actor.allApplicableEffects?.()??actor.effects??[]).filter(e=>!e.disabled&&!e.isSuppressed&&!readEffectClock(e).expired);
const changesFor=e=>Array.from(globalThis.sw25EffectChanges?.(e)??e.system?.changes??e.changes??[]);
export function activeEffectBadges(actor,{combat=null,worldTime=0}={}){
  return activeEffects(actor).map(e=>{
    const duration=durationText(e,{combat,worldTime});
    const changes=changesFor(e).map(describeChange).map(c=>`${c.label} ${c.value}`);
    return {name:e.name??"Effect",img:e.img??e.icon??"icons/svg/aura.svg",duration,title:[e.name,duration,...changes].filter(Boolean).join(" · ")};
  });
}
const manualName=(actor,path,label="Manual modifier")=>actor.flags?.[SYS]?.modWhy?.[path.split(".").at(-1)]||label;
function effectDetail(actor,path,delta,label) {
  const matching=activeEffects(actor).flatMap(e=>changesFor(e).filter(c=>c.key===`system.${path}`).map(c=>`${e.name??"Effect"}: ${describeChange(c).value}`));
  return {value:delta,label:label+(matching.length?" ["+matching.join("; ")+"]":"")};
}
const valid=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
/** Net numeric adjustments to displayed prepared values. Explicit contributors
 * are combined with the rule-engine's base/override report and native effect totals.
 * This intentionally does not estimate undeclared situational modifiers. */
export function statIndicators(actor,context={}) {
  const s=actor.system??{}, report=s.rulesReport??s._rules?.report??{};
  const out={},abDeltas={};
  const partsFor=(pairs)=>pairs.map(([path,label,manual=false])=>manual?{value:n(get(s,path)),label:manualName(actor,path,label)}:effectDetail(actor,path,n(get(s,path)),label));
  const rulesFor=target=>{
    const r=report[target];if(!r||!valid(r.base)||!valid(r.value))return [];
    const steps=(r.steps??[]).map(t=>`${t.source||t.label}: ${t.mode||"add"} ${t.value}`);
    const value=n(r.value)-n(r.base);
    return [{value,label:[r.overridden?"Locked override":r.modded?"Rules / manual adjustment":"Rule modifiers",...steps].join(" · "),force:!!r.overridden}];
  };
  const make=(key,total,parts,extra="")=>{
    if(!valid(total))return;
    parts=parts.filter(p=>n(p.value)||p.force);
    if(!parts.length)return;
    const delta=parts.reduce((a,p)=>a+n(p.value),0),base=n(total)-delta;
    out[key]={delta,base,total:n(total),text:signed(delta),color:delta>0?"plus":delta<0?"minus":"net",
      tip:[`Base: ${base}`,...parts.map(p=>p.label+" "+signed(p.value)),`Current: ${total}`,extra].filter(Boolean).join("\n")};
  };
  for(const k of AB) {
    const a=s.abilities?.[k]??{},race=["dex","agi"].includes(k)?"dex":["str","vit"].includes(k)?"str":"int";
    if(!valid(a.value))continue;
    const base=n(s.abilities?.[race]?.racevalue)+n(a.valuebase)+n(a.valuegrowth);
    const scoreParts=[...partsFor([[`abilities.${k}.valuemodify`,"Manual score adjustment",true],[`abilities.${k}.efvaluemodify`,"Score effects"]]),...rulesFor("ability."+k)];
    // The prepared score is authoritative. This guards against nonlinear locks.
    const accounted=scoreParts.reduce((t,p)=>t+p.value,0),delta=n(a.value)-base;
    if(delta!==accounted)scoreParts.push({label:"Other prepared score adjustment",value:delta-accounted});
    make("ability."+k,a.value,scoreParts);
    const mod=n(a.mod)-Math.floor(base/6);
    const names=scoreParts.filter(p=>p.value).map(p=>p.label).join(", ");
    const efmod=n(a.efmodify);
    abDeltas[k]={score:{value:delta,label:k.toUpperCase()+" score"+(names?" ("+names+")":"")},
      bonus:{value:mod,label:k.toUpperCase()+" bonus"+(names?" ("+names+")":"")+(efmod?" · "+effectDetail(actor,`abilities.${k}.efmodify`,efmod,"Modifier effects").label:"")},base};
    make("bonus."+k,a.mod,[abDeltas[k].bonus]);
  }
  const ability=(k,part="bonus",extra=0)=>{
    if(!abDeltas[k])return {value:0,label:k.toUpperCase()};
    if(part==="bonus"&&extra) {
      const a=s.abilities[k];
      return {...abDeltas[k].bonus,value:Math.floor((n(a.value)+extra)/6)+n(a.efmodify)-Math.floor((abDeltas[k].base+extra)/6)};
    }
    return abDeltas[k][part];
  };

  const w=actor.items?.get?.(s.itemid)??Array.from(actor.items??[]).find(i=>(i.id??i._id)===s.itemid);
  const ws=w?.system??{};
  const selectedAbility=AB.includes(ws.checkabi)?ws.checkabi:null, dmgAbility=AB.includes(ws.powerabi)?ws.powerabi:null;
  const accuracyParts=[...partsFor([["attributes.hitmod","Manual Accuracy",true],["attributes.efhitmod","Accuracy effects"]]),
    ...rulesFor("accuracy"),...(report.weapon?.accuracy?.value?[{value:n(report.weapon.accuracy.value),label:"Weapon rule: "+(report.weapon.accuracy.steps??[]).map(x=>x.source||x.label).join(", ")}]:[])];
  if(w){if(selectedAbility)accuracyParts.push(ability(selectedAbility,"bonus",ws.dedicated&&selectedAbility==="dex"?2:0));accuracyParts.push({value:n(ws.checkmod),label:"Weapon check modifier"});}
  if(w) {
    const all=ws._accParts?.find(p=>p.label==="Effects on all checks")?.value;
    if(n(all))accuracyParts.push({value:n(all),label:[effectDetail(actor,"effect.allsc",n(s.effect?.allsc),"All skill checks").label,effectDetail(actor,"effect.allac",n(s.effect?.allac),"All action checks").label].join(" · ")});
  }
  make("accuracy",s.itemhitbase,accuracyParts);
  const damageParts=[...partsFor([["attributes.dmod","Manual damage",true],["attributes.efdmod","Damage effects"],["attributes.efwphalfmod","Additional power damage"]]),...(report.weapon?.extraDamage?.value?[{value:n(report.weapon.extraDamage.value),label:"Weapon rule: "+(report.weapon.extraDamage.steps??[]).map(x=>x.source||x.label).join(", ")}]:[])];
  if(w){if(dmgAbility)damageParts.push(ability(dmgAbility));damageParts.push({value:n(ws.powermod),label:"Weapon power modifier"},{value:n(ws.dmod),label:"Weapon damage modifier"},{value:n(ws.halfpowmod),label:"Weapon half-power modifier"});}
  make("damage",s.itempowerbase,damageParts);
  if(w&&valid(ws.cvalue)&&valid(s.itemcvalue)&&n(ws.cvalue)>0&&n(s.itemcvalue)!==n(ws.cvalue)){
    const delta=n(s.itemcvalue)-n(ws.cvalue),effects=effectDetail(actor,"effect.efcvalue",n(s.effect?.efcvalue),"Critical threshold effects");
    make("damage.crit",s.itemcvalue,[effects,{value:delta-effects.value,label:"Class and declared feat modifiers / threshold limit"}],"Lower critical threshold is beneficial.");
    // Numeric delta remains signed; color reflects gameplay benefit.
    if(out["damage.crit"])out["damage.crit"].color=delta<0?"plus":"minus";
  }
  const evas=CR.chooseEvasionClass(actor.items??[],s.dodgeskill).item;
  make("evasion",s.dodgebase,[...partsFor([["attributes.dodgemod","Manual Evasion",true],["attributes.efdodgemod","Evasion effects"],["effect.allsc","All skill checks"],["effect.allac","All action checks"]]),...(evas?[ability("agi","bonus",s.shieldDedicated?2:0),{value:n(evas.system?.skillmod),label:evas.name+" class modifier"}]:[]),...rulesFor("evasion")]);
  const reduce=[["attributes.dreduce","Manual damage reduction",true],["attributes.efdreduce","Damage reduction effects"]];
  make("defense",s.attributes?.protectionpoint,[...partsFor([["attributes.ppmod","Manual Defense",true],["attributes.efppmod","Defense effects"],...reduce]),...rulesFor("defense")]);
  make("magicDefense",s.attributes?.magicprotection,partsFor([["attributes.mppmod","Manual Magic Defense",true],["attributes.efmppmod","Magic Defense effects"],...reduce]));
  make("move",s.attributes?.move?.normal,[ability("agi","score"),...partsFor([["attributes.move.movemod","Manual Movement",true],["attributes.move.efmovemod","Movement effects"]]),...rulesFor("move")]);
  make("hp.max",s.hp?.max,[ability("vit","score"),...partsFor([["hp.hpmod","Manual maximum HP",true],["hp.efhpmod","Maximum HP effects"]]),...rulesFor("hp.max")]);
  make("mp.max",s.mp?.max,[...(/^grassrunner/i.test(s.race??"")?[]:[ability("mnd","score")]),...partsFor([["mp.mpmod","Manual maximum MP",true],["mp.efmpmod","Maximum MP effects"]]),...rulesFor("mp.max")]);
  make("loot",context.lootRollBonus??s.lootbonus,[...partsFor([["lootmod","Manual loot bonus",true],["eflootmod","Loot effects"]]),...rulesFor("loot")]);
  for(const [key,ab,it,ef] of [["fortitude","vit",context.contentItem?.vitRes,"vitres"],["willpower","mnd",context.contentItem?.mndRes,"mndres"]]) {
    if(!it)continue;const d=it.system??{};
    make(key,d.checkbase,[...(AB.includes(d.checkabi)?[ability(d.checkabi)]:[]),{value:n(d.checkmod),label:"Manual check modifier"},
      {value:n(d.efckmod),label:effectDetail(actor,"effect."+ef,n(d.efckmod),"Resistance effects").label},
      ...["allck","allsc","allac"].map(k=>effectDetail(actor,"effect."+k,n(d["ef"+k+"mod"]),k+" effects"))]);
  }
  const init=context.initiativeInfo;
  if(init){const item=actor.items?.get?.(init.itemId)??Array.from(actor.items??[]).find(i=>(i.id??i._id)===init.itemId);make("initiative",init.value,[...((init.parts??[]).filter(p=>["effect","rule","player"].includes(p.kind))),...(AB.includes(item?.system?.checkabi)?[ability(item.system.checkabi)]:[])]);}
  for(const k of spellSchools) {
    const cls=s[k+"skillUsed"]||s[k+"skill"];
    if(!cls||cls==="-")continue;
    const c=Array.from(actor.items??[]).find(i=>i.type==="skill"&&i.name===cls);
    make("magic.power."+k,s.attributes?.[k+"power"],[ability("int","bonus",c?.system?.dedicated?2:0),
      ...partsFor([[ `attributes.${k}mod`,"Manual magic modifier",true],[`attributes.ef${k}mod`,"School effects"],["effect.allmgp","All Magic Power effects"]]),...rulesFor("magic.power."+k)]);
  }
  for(const r of [...(context.skillChecks?.rows??[]),...(context.skillChecks?.adventurer??[])]) {
    make("check."+r.id,r.value,[...(r.ability?[ability(r.ability)]:[]),...(r.parts??[]).filter(p=>["effect","rule","player"].includes(p.kind))]);
  }
  return out;
}
