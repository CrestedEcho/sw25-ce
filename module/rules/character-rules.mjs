/** Shared, pure character calculations and guided-builder validation (no Foundry globals).
 * Inputs use native SW25 CE source objects: {type,name,system,flags}; no item writes.
 * Effect fields must already contain applied modifiers when supplied; this does not simulate arbitrary Active Effects.
 */
import {activeAutoGrant,activeBonusGrant,isBonusFeat,featFlags,featSlug} from "./feat-progression.mjs";
import * as RE from "./engine.mjs";
import { abNum as n, abilityMod, abilityTotal } from "./ability-num.mjs";
import { bestClass, classGivesCheck, weaponLimit } from "./class-pick.mjs";
import { nativeCheckNameChanges } from "./check-modifiers.mjs";
import { schoolSkillName } from "./school-class.mjs";

export const XP_TABLES = Object.freeze({
  A: Object.freeze([0,1000,2000,3500,5000,7000,9500,12500,16500,21500,27500,35000,44000,54500,66500,80000]),
  B: Object.freeze([0,500,1500,2500,4000,5500,7500,10000,13000,17000,22000,28000,35500,44500,55000,67000])
});
export function cumulativeClassXp(table, level) {
  const key = String(table ?? "").toUpperCase();
  const lv = Number(level);
  if (!Number.isInteger(lv) || lv < 0 || lv > 15) return 0;
  return XP_TABLES[key]?.[lv] ?? 0;
}
const cls = (items) => [...(items ?? [])].filter(i => i?.type === "skill");
const level = i => n(i?.system?.skilllevel);
const slug = i => String(i?.flags?.["sw25-ce"]?.slug ?? i?.name ?? "").toLowerCase().trim().replace(/\s+/g,"-");
const datum = i => i?.flags?.["sw25-ce"]?.data ?? {};
const equipped = (items) => [...(items ?? [])].filter(i => ["weapon","armor","accessory"].includes(i?.type) && i.system?.equip === true);
export function classTotals(items = []) {
  let xpSpent = 0, advLevel = 0, magicLevel = 0;
  for (const item of cls(items)) {
    const s = item.system ?? {}, lv = level(item);
    // Legacy/custom classes with an unrecognized table can retain explicitly computed XP.
    xpSpent += XP_TABLES[String(s.exptable).toUpperCase()] || s.exptable === "-"
      ? cumulativeClassXp(s.exptable, lv) : n(s.skillexp);
    if (["fighterskill","magicuserskill","otherskill"].includes(s.skilltype)) advLevel = Math.max(advLevel,lv);
    if (s.skilltype === "magicuserskill") magicLevel += lv;
  }
  return {xpSpent,advLevel,magicLevel};
}
/** Compatibility for existing world copies of these explicit Core I feats.
 * The current compendium can supply these exact rules itself; never duplicate such a key.
 * No name-only guesses for unrelated homebrew; accept canonical slugs and exact legacy names.
 * Core I pp. 257, 259. Other ranks are not inferred.
 */
export function weaponFeatRules(item) {
  const raw=item?.system?.rules;
  if (item?.type!=="combatability") return raw;
  const key=slug(item).replace(/-+$/,"");
  const existing=RE.normalizeRules(raw);
  const declaration=existing.flatMap(r=>[].concat(r.predicate??[])).find(t=>String(t).startsWith("declared:"))??`declared:${key}`;
  let wanted=[];
  if (key==="aimed-attack-i") wanted=[
    {key:"attack.accuracy",mode:"add",value:1,predicate:[declaration],label:"Aimed Attack I"},
    {key:"attack.critThreshold",mode:"add",value:1,predicate:[declaration],label:"Aimed Attack I"}
  ];
  if (key==="lethal-strike-i") wanted=[
    {key:"attack.powerRoll",mode:"add",value:1,predicate:[declaration,"attack.melee"],label:"Lethal Strike I"},
    {key:"check.evasion",mode:"add",value:-2,predicate:[declaration,"duration:1round"],label:"Lethal Strike I"}
  ];
  if (["aimed-attack-ii","aimed-attack-iii"].includes(key)) wanted=[{key:"attack.accuracy",mode:"add",value:key.endsWith("-iii")?3:2,predicate:[declaration],label:item.name}];
  if (["lethal-strike-ii","lethal-strike-iii"].includes(key)) {
    wanted=[{key:"attack.powerRoll",mode:"add",value:1,predicate:[declaration,"attack.melee",...(key.endsWith("-iii")?["weapon.checkskillAny:Fencer|Battle Dancer"]:[])],label:item.name}];
    if(key==="lethal-strike-ii")wanted.push({key:"check.evasion",mode:"add",value:-1,predicate:[declaration,"duration:1round"],label:item.name+" risk"});
  }
  if (["power-strike-ii","power-strike-iii"].includes(key)){
    const iii=key.endsWith("-iii");
    wanted=[{key:"attack.extraDamage",mode:"add",value:iii?20:12,predicate:[declaration,"attack.melee",iii?"weapon.checkskill:Fighter":"weapon.checkskillAny:Fighter|Grappler|Battle Dancer",...(iii?["weapon.stance:2H"]:[])],label:item.name},{key:"check.evasion",mode:"add",value:-2,predicate:[declaration,"duration:1round"],label:item.name+" risk"}];
  }
  if (!wanted.length) return raw;
  const added=wanted.filter(r=>!existing.some(x=>x.key===r.key || (r.key==="check.evasion"&&x.key==="evasion.bonus")));
  return [...existing,...added];
}
export function collectCharacterRules(system, items, {declared=[],lingering=[],counters={},declarationState=null}={}) {
  const {advLevel:adv, magicLevel:mg} = classTotals(items);
  const data = {advlevel:adv,mglevel:mg,counters,abilities:{}};
  for (const k of RE.ABILITIES) {
    const value = n(system.abilities?.[k]?.value), mod = n(system.abilities?.[k]?.mod);
    data.abilities[k] = {value,mod}; data[k]=value; data[`${k}mod`]=mod;
  }
  const sources = [];
  const seenAuto=new Set();
  for (const item of items ?? []) {
    if (item.type === "combatability" && !featPrerequisiteStatus(item, items).eligible) continue;
    if(item.type==="combatability"&&isBonusFeat(item)&&!activeBonusGrant(item,items))continue;
    let rules=weaponFeatRules(item);
    if(item.type==="combatability"&&item.system?.featSource==="auto"){
      const key=featSlug(item);if(seenAuto.has(key))continue;seenAuto.add(key);
    }
    // The Battle Dancer bonus feat can never enhance an attack using another class.
    if(isBonusFeat(item)){
      const cls=[...items].find(c=>(c.id??c._id)===featFlags(item).featBonusClass);
      const scope=cls?.name??"Battle Dancer";
      rules=RE.normalizeRules(rules).map(r=>String(r.key).startsWith("attack.")||String(r.key).startsWith("weapon.")?{...r,predicate:[...[].concat(r.predicate??[]),`weapon.checkskill:${scope}`]}:r);
    }
    const ruleItem=rules===item.system?.rules?item:{type:item.type,system:{...item.system,rules},flags:item.flags};
    const lv=RE.ruleSourceLevel(ruleItem,{adv,actorType:"character"});
    if (lv == null) continue;
    const choices=item.flags?.["sw25-ce"]?.choices ?? {};
    sources.push({id:item.id ?? item._id,name:item.name,type:item.type,level:lv,rules,choices,selectors:{...choices}});
  }
  const {active,notes}=RE.collectRules(sources,{data});
  const ctx={armors:equipped(items).filter(i=>i.type==="armor").map(i=>({category:i.system.category,reqstr:i.system.reqstr})),declared,lingering,declarationState,items};
  return {active,notes,ctx};
}
export function baseAbilities(system={}) {
  return Object.fromEntries(RE.ABILITIES.map(k=>{
    const value=abilityTotal({...system,_abilitiesPrepared:false},k);
    const ab=system.abilities?.[k] ?? {};
    return [k,{...ab,value,mod:Math.floor(value/6)+n(ab.efmodify)}];
  }));
}
export function chooseEvasionClass(items, selected="", {retainLegacy=true}={}) {
  const wanted=String(selected ?? "").trim();
  if (wanted === "-") return {item:null, warning:null};
  if (!wanted) return {item:bestClass(cls(items).filter(i=>level(i)>0),"evasion"),warning:null};
  const item=cls(items).find(i=>i.name===wanted && level(i)>0);
  if(item && classGivesCheck(item,"evasion")) return {item,warning:null};
  return {item:retainLegacy ? item ?? null : bestClass(cls(items).filter(i=>level(i)>0),"evasion"),
    warning:`${wanted} does not grant Evasion under RAW. Choose an eligible class, or keep this explicit legacy/homebrew selection.`};
}
export function baseVitals(system, items, abilities, {advLevel,magicLevel}=classTotals(items)) {
  const a=system.attributes??{}, hp=system.hp??{}, mp=system.mp??{};
  const race=[...(items??[])].find(i=>i.type==="race");
  const grassrunner=/^grassrunner(?:-|$)/.test(slug(race??{name:system.race}));
  return {
    hp:n(abilities.vit?.value)+3*advLevel+n(hp.hpmod)+n(hp.efhpmod),
    mp:(grassrunner ? 0 : n(abilities.mnd?.value)+3*magicLevel)+n(mp.mpmod)+n(mp.efmpmod),
    move:n(abilities.agi?.value)+n(a.move?.movemod)+n(a.move?.efmovemod)+(equipped(items).some(i=>i.type==="armor" && i.system.dedicated===true && ["metalarmor","nonmetalarmor"].includes(i.system.category))?2:0)
  };
}
export function baseDefense(system, items) {
  const a=system.attributes??{}, gear=equipped(items).filter(i=>i.type==="armor" || i.type==="accessory");
  // CE native armor defense (pp), plus actor modifiers; accessory defense is a rule target.
  return gear.filter(i=>i.type==="armor").reduce((t,i)=>t+n(i.system.pp),0)+n(a.ppmod)+n(a.efppmod)+n(a.dreduce)+n(a.efdreduce);
}
export function baseEvasion(system,items,selection=chooseEvasionClass(items,system.dodgeskill)) {
  const a=system.attributes??{}, gear=equipped(items).filter(i=>i.type==="armor");
  const skill=selection.item, dedicated=gear.some(i=>i.system.category==="shield" && i.system.dedicated===true);
  return (skill?level(skill)+abilityMod(system,"agi",dedicated?2:0)+n(skill.system.skillmod):0)+gear.reduce((t,i)=>t+n(i.system.dodge),0)+n(a.dodgemod)+n(a.efdodgemod)+n(system.effect?.allsc)+n(system.effect?.allac);
}
/** Opt-in racial fallback for newly generated actors. Existing manually configured actors are untouched. */
export function racialWillpowerBonus(system,items,{managed=false}={}) {
  if(!managed) return 0;
  const race=[...(items??[])].find(i=>i.type==="race");
  return /^shadow(?:-|$)/.test(slug(race??{name:system?.race})) ? 4 : 0;
}
export function previewCharacter(system={},items=[],{managedRacialChecks}={}) {
  const totals=classTotals(items);
  // Selectively copy mutable leaves; native Foundry documents may not be structured-cloneable.
  const a=system.attributes??{};
  const sd={...system,attributes:{...a,move:{...a.move},advlevel:{...a.advlevel,value:totals.advLevel},mglevel:{...a.mglevel,value:totals.magicLevel}},hp:{...system.hp},mp:{...system.mp},abilities:baseAbilities(system)};
  const eng=collectCharacterRules(sd,items);
  RE.applyActorTargets(sd,eng.active,sd.overrides,eng.ctx,RE.ABILITIES.map(k=>`ability.${k}`));
  for(const ab of Object.values(sd.abilities)) ab.mod=Math.floor(ab.value/6)+n(ab.efmodify);
  sd._abilitiesPrepared=true;
  const vit=baseVitals(sd,items,sd.abilities,totals), selection=chooseEvasionClass(items,sd.dodgeskill);
  sd.hp.max=vit.hp; sd.mp.max=vit.mp; sd.attributes.move.normal=vit.move;
  sd.attributes.protectionpoint=baseDefense(sd,items);
  sd.dodgebase=baseEvasion(sd,items,selection);
  for(const school of RE.SCHOOLS) {
    const name=schoolSkillName(sd,items,school), c=cls(items).find(i=>i.name===name);
    sd.attributes[`${school}power`]=c ? level(c)+abilityMod(sd,"int",c.system.dedicated?2:0)+n(c.system.skillmod)+n(a[`${school}mod`])+n(a[`ef${school}mod`])+n(sd.effect?.allmgp):0;
  }
  RE.applyActorTargets(sd,eng.active,sd.overrides,eng.ctx,["hp.max","mp.max","evasion","defense","move",...RE.SCHOOLS.map(s=>`magic.power.${s}`)]);
  const check=(name,key)=> {
    const item=[...(items??[])].find(i=>i.type==="check" && (String(i.name).toLowerCase()===name || (i.system?.checkskill==="adv" && i.system?.checkabi===key)));
    const racial=key==="mnd"?racialWillpowerBonus(sd,items,{managed:managedRacialChecks??!item}):0;
    return totals.advLevel+n(sd.abilities[key]?.mod)+n(item?.system?.checkmod)+n(item?.system?.checkfixmod)+n(sd.effect?.allsc)+n(sd.effect?.allck)+n(sd.effect?.[key==="vit"?"vitres":"mndres"])+nativeCheckNameChanges(sd,item?.name??name).reduce((a,c)=>a+c.value,0)+racial;
  };
  const movement=Math.max(0,n(sd.attributes.move.normal));
  return {abilities:sd.abilities,...totals,xpRemaining:n(a.totalexp)-totals.xpSpent,
    hp:sd.hp.max,mp:sd.mp.max,defense:sd.attributes.protectionpoint,evasion:sd.dodgebase,
    fortitude:check("fortitude","vit"),willpower:check("willpower","mnd"),
    moveLimited:Math.min(3,movement),moveNormal:movement,moveFull:movement*3,
    magicPower:Object.fromEntries(RE.SCHOOLS.map(s=>[s,sd.attributes[`${s}power`]])),
    warnings:selection.warning?[issue("evasion-class",selection.warning,"warn")]:[]};
}
const issue = (id,message,severity="error") => ({id,severity,message});
export function validateClasses(items=[]) {
  const issues=[], classes=cls(items), seen=new Set(), race=[...items].find(i=>i.type==="race");
  const restricted=String(race?.system?.restricted ?? "").toLowerCase().trim();
  for(const c of classes) {
    const k=slug(c), lv=level(c);
    if(seen.has(k)) issues.push(issue(`class-duplicate-${k}`,`Duplicate class: ${c.name}.`)); seen.add(k);
    if(!Number.isInteger(lv)||lv<1||lv>15) issues.push(issue(`class-level-${k}`,`Invalid ${c.name} class level.`));
    if(/\sor\s/i.test(c.name)) issues.push(issue(`class-alternative-${k}`,`Choose one of the starting classes: ${c.name}.`));
    if(race && restricted && !/^none\b|^no class restriction/.test(restricted) && restricted.includes(String(c.name).toLowerCase())) issues.push(issue(`class-race-${k}`,`${race.name} normally cannot learn ${c.name}: ${race.system.restricted}`));
    const flags=c.flags?.["sw25-ce"]??{};
    const pending=RE.planGrants(c.system?.autoFeats,lv,flags.choices??{},[],flags.grantOverrides??{}).pending;
    if(pending.length){
      const groups=[...new Set(pending.map(g=>g.choose))].join(", ");
      issues.push(issue(`class-choice-${k}`,`${c.name}: ${pending.length} class choice(s) not recorded in the grant system (${groups}). Complete the choices when prompted, or verify manual selections.`,"warn"));
    }
  }
  return issues;
}
/** Evaluate explicit level requirements; ambiguous or homebrew prose is advisory, never invented.
 * Compound prerequisites may contain independently checkable level clauses. Feat-chain/category
 * requirements remain visible for manual review because upgrades can replace older feat documents. */
export function featPrerequisiteStatus(feat, items=[], {advLevel:preparedAdvLevel}={}) {
  const s=feat?.system??{}, flags=feat?.flags?.["sw25-ce"]??{};
  const advLevel=preparedAdvLevel==null?classTotals(items).advLevel:n(preparedAdvLevel), classes=cls(items);
  const raceLevel=n(flags.raceLevel);
  if(feat?.type==="combatability"&&!flags.fromRace&&s.featSource==="auto"&&!flags.homebrew&&!activeAutoGrant(feat,items))
    return {eligible:false,reason:"Automatic feat not currently earned by any eligible class.",review:false};
  if(isBonusFeat(feat)&&!activeBonusGrant(feat,items))return {eligible:false,reason:"Requires Battle Dancer level 1.",review:false};
  if (raceLevel>Math.max(1,advLevel)) return {eligible:false,reason:`Requires Adventurer Level ${raceLevel}.`,review:false};
  if(feat?.type==="combatability" && s.featSource==="slot" && n(s.featLevel)>advLevel)
    return {eligible:false,reason:`Requires Adventurer Level ${n(s.featLevel)} (feat slot).`,review:false};
  const req=String(datum(feat).prereq??s.cond??s.prereq??"").trim();
  if(!req||/^none\.?$|^-$/.test(req.toLowerCase())) return {eligible:true,reason:null,review:false};
  let review=false;
  // A comma may separate class alternatives, not requirements (e.g. Tenacity).
  // Split completed prerequisite clauses only, keeping a comma-separated subject intact.
  for (const raw of req.replace(/(\]|\)|\d\+?|\bor higher),\s*/gi,"$1\u001f").split("\u001f")) {
    const part=raw.trim().replace(/\s*\((?:gained automatically|automatic)\)\s*$/i,"");
    const m=part.match(/^(.+?)\s+(?:class(?:es)?\s+)?(?:level|lvl\.?|lv\.?)\s*(\d+)\s*(?:\+|or higher)?$/i);
    if(!m) {review=true;continue;}
    const subject=m[1].trim(), threshold=Number(m[2]);
    let ok;
    if(/^(?:adv\.?|adventurer)$/i.test(subject)) ok=advLevel>=threshold;
    else {
      const wizard=subject.match(/^(?:(any|\d+)\s+)?wizard(?:-type)?(?:\s+classes?)?$/i);
      if(wizard) {
        const count=wizard[1] && /^\d+$/.test(wizard[1]) ? Number(wizard[1]) : 1;
        ok=new Set(classes.filter(c=>c.system?.skilltype==="magicuserskill"&&level(c)>=threshold).map(slug)).size>=count;
      } else if(/\band\b/i.test(subject)) {review=true;continue;}
      else {
        const names=subject.split(/\s*[/,]\s*(?:or\s+)?|\s+or\s+/i).map(x=>x.trim().toLowerCase()).filter(Boolean);
        // Known class names can be absent on the actor; custom class names in level clauses
        // are only definitive if present on the character or included in the core roster.
        const known=new Set(["fighter","grappler","fencer","battle dancer","marksman","sorcerer","conjurer","priest","artificer","fairy tamer","druid","daemonologist","abyss gazer","bibliomancer","scout","ranger","sage","enhancer","bard","rider","alchemist","tactician","geomancer","dark hunter","heritor",...classes.map(c=>String(c.name).toLowerCase())]);
        if(names.some(x=>!known.has(x))) {review=true;continue;}
        ok=classes.some(c=>names.includes(String(c.name).toLowerCase())&&level(c)>=threshold);
      }
    }
    if(!ok) return {eligible:false,reason:`Requires ${part}.`,review};
  }
  return {eligible:true,reason:review?`Review prerequisites: ${req}`:null,review};
}
export function validateFeats(items=[]) {
  const issues=[], totals=classTotals(items), seen=new Set(), slots=new Set();
  const allFeats=[...items].filter(i=>i.type==="combatability");
  const feats=allFeats.filter(i=>["slot","auto","bonus"].includes(i.system?.featSource));
  for(const f of allFeats.filter(i=>!["slot","auto","bonus"].includes(i.system?.featSource)))
    issues.push(issue(`feat-unslotted-${slug(f)}`,`${f.name} is not in an active feat slot or class/race grant; its automated effects do not apply.`,"warn"));
  for(const f of feats) {
    const k=slug(f), s=f.system ?? {}, l=n(s.featLevel);
    if(k==="repeated-strike-i"&&!equipped(items).some(i=>i.type==="weapon" && /^2h$/i.test(String(i.system.usage??"").trim())))
      issues.push(issue(`feat-use-${k}`,`${f.name} requires a two-handed melee attack; no equipped 2H weapon found.`,"warn"));
    if(s.featSource==="slot") {
      if(!Number.isInteger(l)||l<1||l%2!==1||l>totals.advLevel) issues.push(issue(`feat-level-${k}`,`${f.name} uses a locked or invalid AL ${l} feat slot.`));
      if(slots.has(l)) issues.push(issue(`feat-slot-${l}`,`Multiple feats occupy AL ${l}.`)); slots.add(l);
      if(seen.has(k)) issues.push(issue(`feat-duplicate-${k}`,`Duplicate selected feat: ${f.name}.`));
      seen.add(k);
      const status=featPrerequisiteStatus(f,items);
      if(!status.eligible && !status.reason.includes("(feat slot)")) issues.push(issue(`feat-prereq-${k}`,`${f.name}: ${status.reason}`));
      else if(status.review) issues.push(issue(`feat-prereq-review-${k}`,`${f.name}: ${status.reason}`,"warn"));
    }
  }
  return issues;
}
export function validateEquipment(items=[],abilities={}, {className}={}) {
  const issues=[], list=equipped(items), classes=cls(items);
  const dodge=className ? classes.find(c=>c.name===className) : bestClass(classes.filter(c=>level(c)>0),"evasion");
  const strength=n(abilities.str?.value ?? abilities.str?.score ?? abilities.str);
  const sd={abilities:Object.fromEntries(RE.ABILITIES.map(k=>[k,{value:n(abilities[k]?.value ?? abilities[k]?.score ?? abilities[k]),mod:n(abilities[k]?.mod)}]))};
  const {active}=collectCharacterRules(sd,items);
  const armors=list.filter(i=>i.type==="armor" && i.system.category!=="shield"), shields=list.filter(i=>i.type==="armor" && i.system.category==="shield"), weapons=list.filter(i=>i.type==="weapon");
  if(armors.length>1) issues.push(issue("armor-multiple","More than one body armor is equipped."));
  if(shields.length>1) issues.push(issue("shield-multiple","More than one shield is equipped."));
  if(weapons.length>2 || shields.length+weapons.length>2 || (weapons.some(w=>String(w.system.usage)==="2H") && shields.length+weapons.length>1)) issues.push(issue("hands-conflict","Equipped weapons and shields exceed the available hands."));
  for(const item of list) {
    if(!["weapon","armor"].includes(item.type)) continue;
    const s=item.system, k=slug(item), cat=s.category, req=n(s.reqstr);
    const chosen=item.type==="weapon" ? (classes.find(c=>c.name===s.checkskill) ?? bestClass(classes,"accuracy",weaponLimit(item)) ?? dodge) : dodge;
    const ck=slug(chosen);
    const fencer=ck==="fencer" || (item.type==="armor" && slug(dodge)==="fencer");
    const limit=fencer?Math.ceil(strength/2):strength;
    if(req>limit) issues.push(issue(`equip-str-${k}`,`${item.name}: minimum STR ${req} exceeds ${fencer?"Fencer ":""}limit ${limit}.`));
    const notes=[datum(item).notes,datum(item).classRestriction,s.overview].join(" ");
    if(item.type==="armor" && ["grappler","battle-dancer"].includes(slug(dodge))) {
      if(cat==="shield") issues.push(issue(`equip-shield-${k}`,`${dodge.name} cannot equip a shield.`));
      else if(!/grapplers?\s+(?:may equip|only)/i.test(notes) && !/^(cloth armor|point guard)$/i.test(item.name)) issues.push(issue(`equip-armor-${k}`,`${dodge.name} requires Grappler-compatible armor: ${item.name} is not marked compatible.`));
    }
    if(item.type==="weapon" && chosen && !classGivesCheck(chosen,"accuracy",weaponLimit(item))) issues.push(issue(`equip-class-${k}`,`${chosen.name} cannot use ${item.name} for Accuracy.`));
    if(item.type==="weapon" && !chosen) issues.push(issue(`equip-untrained-${k}`,`No eligible Accuracy class for ${item.name}. Review intended weapon use.`,"warn"));
    const rank=RE.rankCheck(active,{type:item.type,category:cat,rank:s.rank});
    if(!rank.ok) issues.push(issue(`equip-rank-${k}`,`${item.name}: rank ${rank.needed} needs a matching Proficiency feat.`));
  }
  return issues;
}
