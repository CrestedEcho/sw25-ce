import { recoveryKind,recoveryPowerPt,recoveryDescription } from "../rules/recovery-info.mjs";
import { declareSlugsFor } from "../rules/ability-use.mjs";
import { isDeclared } from "../rules/combat-state.mjs";
import { featureAvailability, itemTiming } from "./sheet-feedback.mjs";
import { descriptionFor } from "../rules/techniques.mjs";
/** Presentation-only model for the compact player sheet. Values are supplied by
 * the existing actor preparation, weapon cards and skill-check model. No combat
 * context checks, no resource calculations, and no automatic actor edits. */
const idOf = item => String(item?.id ?? item?._id ?? "");
const sign = value => Number.isFinite(Number(value)) && value !== "" && value != null ? (Number(value) >= 0 ? "+" : "") + Number(value) : "—";
export const TECHNIQUE_KINDS = new Set(["enhancearts","magicalsong","alchemytech","tactics","phasearea","ridingtrick","infusion","essenceweave","barbarousskill"]);
const allowed = new Set(["weapon","combatability","raceability","otherfeature","spell","consumable","item","armor","accessory","resource","skill","check","action",...TECHNIQUE_KINDS]);
const n = x => Number(x) || 0;
function timing(s) {
  return [s.main ? "Major" : "", s.aux ? "Minor" : "", s.decla ? "Declare" : "", s.prep ? "Preparation" : "", s.constant ? "Passive" : ""].filter(Boolean).join(" / ") || "—";
}
function notes(s, suffix) {
  return [["up","↑"],["down","↓"],["charm","♥"]].map(([key,icon])=>n(s[key+suffix])?icon+" "+n(s[key+suffix]):"").filter(Boolean).join(" · ");
}
export function techniqueSummary(item) {
  const s=item?.system??{};
  if(item?.type==="magicalsong") {
    if(s.type==="final") return notes(s,"cost") || "Review Rhythm cost";
    const base=notes(s,"get"), extra=notes(s,"add");
    return [base&&"Gain "+base,extra&&"Flourish "+extra+(s.singpoint?" ("+s.singpoint+")":"")].filter(Boolean).join(" · ");
  }
  if(item?.type==="tactics") return ["Rank "+(s.rank??"—"),n(s.get)?"Edge +"+s.get:"",n(s.cost)?"Edge −"+s.cost:""].filter(Boolean).join(" · ");
  if(item?.type==="phasearea") return [s.mincost != null?"Qi "+s.mincost+(s.maxcost&&s.maxcost!==s.mincost?"–"+s.maxcost:""):"",s.time].filter(Boolean).join(" · ");
  return [s.mpcost?"MP "+s.mpcost:"",s.hpcost?"HP "+s.hpcost:"",s.time].filter(Boolean).join(" · ") || "Review details";
}
export function compactItemRow(item,weaponCards=[],extra={}) {
  const id=idOf(item),s=item?.system??{},type=item?.type;
  if(!id||!allowed.has(type)) return null;
  const weapon=weaponCards.find(w=>w.id===id), recovery=recoveryKind(item);
  let route="open",button="Open",summary="",value="",group="other",label=itemTiming(item).label;
  if(type==="weapon"&&weapon) {
    route="weapon";button="Post";group="weapons";label="Attack";
    summary=[weapon.sub,weapon.equipped?"Equipped":"Unequipped",weapon.dmg].filter(Boolean).join(" · ");
    value=sign(weapon.acc)+" Acc.";
  } else if(type==="spell") {route="spell";button="Post";group="magic";label=itemTiming(item).label;summary=[s.time,s.range,s.target].filter(Boolean).join(" · ");value=s.mpcost!=null&&s.mpcost!==""?"MP "+s.mpcost:"";}
  else if(TECHNIQUE_KINDS.has(type)) {route="technique";button="Use";group="magic";summary=techniqueSummary(item);}
  else if(type==="combatability"||type==="raceability"||type==="otherfeature"||type==="action"){
    route="item"; button=s.clickitem==="all"||!s.clickitem?"Post":"Roll";group="features";label=itemTiming(item).label;summary=[s.overview,s.time].filter(Boolean).join(" · ");
  } else if(type==="consumable"){route="consumable";button="Use";group="consumables";value=s.quantity!=null?"×"+s.quantity:"";summary=recovery?`Recover ${recovery.toUpperCase()} · Use spends one item.`:"Use consumes an available item; Post is reference only.";}
  else if(type==="check"){route="item";button=s.clickitem==="all"?"Post":"Roll";value=sign(s.checkbase);summary="Custom check";}
  else if(type==="resource"){value=s.quantity!=null?String(s.quantity):"";summary="Resource";}
  else if(type==="skill"){value="Lv "+(s.skilllevel??"—");summary="Class";}
  else if(type==="item"&&(s.usedice||s.usepower||s.useeffect)){route="item";button=s.clickitem==="all"?"Post":"Roll";group="consumables";summary="Item action";}
  let powerPt=recovery?recoveryPowerPt(item):weapon?.powerPt??null, spellPower=null, hasSpellPower=false;
  if(type==="spell") {
    spellPower=s.power&&typeof s.power==="object"?s.power:item.flags?.["sw25-ce"]?.data?.power??(s.usepower?s.power:null);
    hasSpellPower=spellPower!=null&&spellPower!=="";
  } else if(TECHNIQUE_KINDS.has(type)) {
    const meta=descriptionFor(item);
    if(meta.powerResult){spellPower=s.power&&typeof s.power==="object"?s.power:meta.powerRate??s.power;hasSpellPower=spellPower!=null&&spellPower!=="";}
  }
  const lock=featureAvailability(item,extra.items??[],extra.advLevel),slugs=group==="features"?declareSlugsFor(item):[];
  return {key:"item:"+id,id,hasDeclare:slugs.length>0,declared:slugs.length>0&&isDeclared(extra.declare,slugs),locked:!lock.eligible,lockReason:lock.reason,timingTip:itemTiming(item).tip,checkHint:group==="magic"?itemTiming(item).checkHint:"",name:item.name??"Item",img:item.img??"",type,route,button,summary,value,group,timing:label,detail:recoveryDescription(item),equipped:weapon?.equipped??null,hasCast:type==="spell",consumable:type==="consumable",powerPt,spellPower,hasSpellPower,spellPt:hasSpellPower?s.powertable:null};
}
export function compactModel(items,weaponCards,skillChecks,stored,extra={}) {
  const itemRows=Array.from(items??[]).map(i=>compactItemRow(i,weaponCards,{items,advLevel:extra.advLevel,declare:extra.declare})).filter(Boolean);
  // Two owned weapons can share a name. Distinguish them without renaming the items.
  const weapons=itemRows.filter(r=>r.group==="weapons");
  for(const row of weapons){
    const same=weapons.filter(r=>r.name===row.name);
    if(same.length>1) {
      row.displayName=row.name+" · "+(extra.weaponSlots?.[row.id]??String(same.indexOf(row)+1));
    }
  }
  for(const row of itemRows) if(row.displayName) row.name=row.displayName;
  // Existing skill rows contain their actual selected class, situational modifiers,
  // grants and final value. Never substitute the theoretical package number for a check.
  const checks=[...(skillChecks?.rows??[]),...(skillChecks?.adventurer??[])].map(r=>({key:"check:"+r.id,id:r.id,name:r.label,value:sign(r.value),route:"check",button:"Roll",summary:r.calc??"",combat:!!r.times?.[0]?.combat}));
  const special=[
    {key:"quick:initiative",name:"Initiative",route:"initiative",button:"Roll",value:sign(extra.initiative?.value)},
    {key:"quick:loot",name:"Roll Loot",route:"loot",button:"Roll",value:sign(extra.loot)},
    {key:"quick:evasion",name:"Evasion",route:"evasion",button:"Roll",value:sign(extra.evasion)},
    ...(extra.fortitude!=null?[{key:"quick:fortitude",name:"Fortitude",route:"fortitude",button:"Roll",value:sign(extra.fortitude)}]:[]),
    ...(extra.willpower!=null?[{key:"quick:willpower",name:"Willpower",route:"willpower",button:"Roll",value:sign(extra.willpower)}]:[]),
  ];
  const rows=[...itemRows,...checks,...special];
  const byKey=new Map(rows.map(r=>[r.key,r]));
  const marked=Array.from(items??[]).filter(i=>i.system?.bookmark).map(i=>"item:"+idOf(i));
  const suggested=[...itemRows.filter(r=>r.group==="weapons"&&r.equipped),...itemRows.filter(r=>r.group==="features"&&!r.locked&&r.timing.includes("Declare")),...itemRows.filter(r=>r.group==="magic"&&!r.locked),...special.filter(r=>r.key==="quick:evasion"),...checks.filter(r=>r.id==="search")].map(r=>r.key).slice(0,5);
  // Explicit empty list means the player removed all favorites. Missing means initialize.
  const keys=Array.isArray(stored)?stored:marked.length?marked:suggested;
  const pins=[...new Set(keys)].filter(key=>byKey.has(key));
  const pinned=new Set(pins),groups=["weapons","features","consumables","magic"].map(key=>({key,rows:itemRows.filter(r=>r.group===key).map(r=>({...r,pinned:pinned.has(r.key)}))})).filter(g=>g.rows.length);
  return {pins,favorites:pins.map(key=>byKey.get(key)),groups,rows,checks,hasMonsterKnowledge:checks.some(r=>r.id==="monster-knowledge")};
}
export function favoriteChange(pins,key,operation,validKeys) {
  if(!validKeys.includes(key)) return [...pins];
  const result=[...new Set(pins)],at=result.indexOf(key);
  if(operation==="toggle") {if(at<0) result.push(key);else result.splice(at,1);}
  else if(operation==="up"&&at>0) [result[at-1],result[at]]=[result[at],result[at-1]];
  else if(operation==="down"&&at>=0&&at<result.length-1) [result[at+1],result[at]]=[result[at],result[at+1]];
  return result;
}
export function actorPinKey(uuid) { return String(uuid??"").replaceAll(".","_"); }
