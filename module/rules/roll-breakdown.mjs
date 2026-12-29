/** Named components for spell, technique and resistance checks. Display the
 * prepared item standard value, never recompute it into a different roll. */
import { nativeCheckNameChanges } from "./check-modifiers.mjs";
import { abilityMod } from "./ability-num.mjs";
import { partsTo, pcEvasion, monsterCheck } from "./attack-card.mjs";
import { sbResistFor } from "./sb-resist.mjs";
const n=x=>Number.isFinite(Number(x))?Number(x):0;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const SCHOOL={sorcerer:"sc",conjurer:"cn",wizard:"wz",priest:"pr",magitech:"mt",fairy:"fr",druid:"dr",daemon:"dm",abyssal:"ab",bibliomancer:"bm"};
const ABIL={dex:"Dexterity",agi:"Agility",str:"Strength",vit:"Vitality",int:"Intelligence",mnd:"Spirit"};
function namedEffects(actor,key,total,label) {
  // Only decompose simple additive changes when their sum is a verified part
  // of the actual prepared value. Overrides/multipliers remain a reconciled row.
  const effects=Array.from(actor.allApplicableEffects?.()??actor.effects??[]).filter(e=>!e.disabled&&!e.isSuppressed&&!e.duration?.expired);
  const entries=[];
  for(const e of effects){
    const normalized=typeof globalThis.sw25EffectChanges==="function";
    const changes=Array.from(globalThis.sw25EffectChanges?.(e)??e.system?.changes??e.changes??[]);
    for(const c of changes.filter(c=>c.key===key)) {
      if(![undefined,2].includes(c.mode)||!["add","subtract",undefined].includes(c.type))return [{label,value:n(total)}];
      entries.push({label:e.name??label,value:(c.type==="subtract"&&!normalized?-1:1)*n(c.value)});
    }
  }
  const sum=entries.reduce((a,x)=>a+x.value,0);
  // A matching sum is verification that these effect changes explain the value.
  return entries.length&&sum===n(total)?entries:[{label,value:n(total)}];
}
function itemParts(actor,item,power=false){
  const s=item.system??{}, sd=actor.system??{}, attrs=sd.attributes??{}, items=Array.from(actor.items??[]);
  const k=power?"power":"check",skill=s[k+"skill"],abi=s[k+"abi"];
  const cls=items.find(i=>i.type==="skill"&&String(i.name).toLowerCase()===String(skill??"").toLowerCase());
  let level=skill==="adv"?n(attrs.advlevel?.value):n(cls?.system?.skilllevel);
  const manual=n(s[k+"mod"]), result=[{label:skill==="adv"?"Adventurer level":cls?cls.name+" level":"Class level",value:level},{label:(ABIL[abi]??"Ability")+" bonus",value:abilityMod(sd,abi,cls?.system?.dedicated?2:0)},{label:"Item modifier",value:manual}];
  const add=(key,label)=>result.push(...namedEffects(actor,"system.attributes."+key,attrs[key],label));
  const school=SCHOOL[s.type];
  if(!power&&(s.applycheck==="-"||s.applycheck===false)){
    result.push(...namedEffects(actor,"system.effect.allsc",sd.effect?.allsc,"Skill-check effects (incl. resistance)"),...namedEffects(actor,"system.effect.allac",sd.effect?.allac,"Action-check effects (excl. resistance)"));
  }
  if(item.type==="spell"){
    result.push(...namedEffects(actor,"system.effect.allmgp",sd.effect?.allmgp,"All Magic Power effects"));
    if(school){
      result.push({label:"School manual modifier",value:n(attrs[school+"mod"])});
      add("ef"+school+"mod","School Magic Power effects");add("ef"+school+(power?"pwmod":"ckmod"),power?"School power effects":"School casting effects");add(power?"efmpwall":"efmckall",power?"All spell damage effects":"All casting effects");
    }
  }
  if(item.type==="magicalsong")add(power?"efmspwmod":"efmsckmod",power?"Bardic Power effects":"Performance effects");
  if(item.type==="alchemytech"&&!power)add("efatckmod","Evocation effects");
  if(item.type==="essenceweave")add(power?"efewpwmod":"efewckmod","Mental Power effects");
  return result;
}
export function checkPartsFor(actor,item,total,{power=false,statBlock=false,extra=[]}={}){
  if(statBlock)return partsTo(total,[{label:power?"Stat block Magic Power":"Stat block standard value",value:total}]);
  const parts=itemParts(actor,item,power);
  // Imported techniques can omit native check metadata; a derived base is
  // labelled rather than attributing it to a guessed class or ability.
  return partsTo(total,[...parts,...extra],"Remaining prepared modifiers");
}
export function resistanceCheck(actor,kind="Willpower",part=null){
  const sd=actor?.system??{};
  const key=kind==="Fortitude"?"Vitres":kind==="Evasion"?"Dodge":"Mndres";
  if(sd.sbView?.parts?.length){const pair=sbResistFor(sd.sbView,key,part);return monsterCheck(kind,pair);}
  if(kind==="Evasion")return pcEvasion(sd,actor?.flags?.["sw25-ce"]?.modWhy??{});
  const abi=key==="Vitres"?"vit":"mnd";
  const item=Array.from(actor?.items??[]).find(i=>i.type==="check"&&(String(i.name).toLowerCase()===kind.toLowerCase()||(i.system?.checkskill==="adv"&&i.system?.checkabi===abi)));
  if(!item||!Number.isFinite(Number(item.system?.checkbase)))return null;
  const s=item.system;
  const parts=partsTo(s.checkbase,[{label:"Adventurer level",value:n(sd.attributes?.advlevel?.value)},{label:ABIL[abi]+" bonus",value:abilityMod(sd,abi)},{label:"Manual check modifier",value:n(s.checkmod)+n(s.checkfixmod)},...namedEffects(actor,"system.effect."+abi+"res",sd.effect?.[abi+"res"],kind+" effects"),...namedEffects(actor,"system.effect.allsc",sd.effect?.allsc,"Skill-check effects (incl. resistance)"),...namedEffects(actor,"system.effect.allck",sd.effect?.allck,"Named check effects (legacy)"),...nativeCheckNameChanges(sd,item.name).flatMap(c=>namedEffects(actor,c.key,c.value,"Named check effects"))],"Remaining prepared modifiers");
  const base=n(s.checkbase);
  return {label:kind,mod:base,formula:`2d6${base>=0?"+":""}${base}`,parts};
}
export function breakdownHTML({dice=[],natural=null,total,parts=[],fixed=false}={}){
  const ds=Array.isArray(dice)?dice:[];
  const nat=natural??ds.reduce((a,b)=>a+n(b),0);
  return `<details class="sw25-sc-more"><summary>Roll breakdown</summary><div class="sw25-sc-desc">${fixed?"Fixed success value":`Dice: ${ds.length?ds.map(esc).join(" + "):esc(nat)} = ${esc(nat)}`}${parts.map(p=>`<br>${esc(p.label)}: ${n(p.value)>=0?"+":""}${esc(p.value)}`).join("")}<br><strong>Total: ${esc(total)}</strong></div></details>`;
}

export function criticalPartsFor(actor,item,actual,nonCritical=false){
  if(nonCritical)return [{label:"Healing / MP recovery does not critical",value:13}];
  const sys=item.system??{},base=Number(sys.powerCrit)||Number(sys.cvalue)||10,key=item.type==="spell"?"efspellcvalue":"efcvalue";
  return partsTo(actual,[{label:"Base critical threshold",value:base},...namedEffects(actor,"system.effect."+key,actor.system?.effect?.[key],"Critical threshold effects")],"Remaining threshold adjustment");
}
