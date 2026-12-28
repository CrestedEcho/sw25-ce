import { SKILL_CHECK_CATALOG } from "../data/skill-check-catalog.mjs";
import { checkReference } from "../data/check-reference.mjs";
import {ADVENTURER_CHECKS, GROUP_ORDER, checkLabel, checkTime, rollFormula, calcText} from "./skill-checks.mjs";
export const CREATURE_CHECK_FLAG="creatureChecks";
const int=v=>Number.isFinite(Number(v))?Math.max(-999,Math.min(999,Math.trunc(Number(v)))):0;
const signed=v=>v<0?String(v):"+"+v;
export const CREATURE_GROUPS=["creature",...GROUP_ORDER];
export function normalizeCreatureChecks(raw={}){
 const groups={},rows={},custom=[];
 for(const key of CREATURE_GROUPS)groups[key]=int(raw?.groups?.[key]);
 const definitions=[...ADVENTURER_CHECKS.map(c=>({id:"adv-"+c.id})),...SKILL_CHECK_CATALOG.filter(c=>c.id!=="initiative")];
 const seen=new Set(definitions.map(c=>c.id));
 for(const c of Array.isArray(raw?.custom)?raw.custom:[]){
   if(!/^custom-[a-z0-9-]+$/.test(c?.id??"")||seen.has(c.id))continue;
   const label=String(c.label??"").trim().slice(0,80);if(!label)continue;
   seen.add(c.id);custom.push({id:c.id,label,group:CREATURE_GROUPS.includes(c.group)?c.group:"other",purpose:String(c.purpose??"").slice(0,300),timing:String(c.timing??"").slice(0,80),restrictions:String(c.restrictions??"").slice(0,300)});
 }
 for(const id of seen){const r=raw?.rows?.[id];if(r)rows[id]={applies:r.applies===true,mod:int(r.mod)};}
 return {groups,rows,custom};
}
/** NPC/monster stat blocks provide no PC ability/class calculation. Every number is GM entered.
 * Default 0 and opt-in group bonus; no actor level, implied ability, effect package or hidden class bonus. */
export function buildCreatureChecks(raw={}, {npc=false,editable=false}={}){
 const data=normalizeCreatureChecks(raw);
 const defs=[...ADVENTURER_CHECKS.map(c=>({id:"adv-"+c.id,group:"creature",label:checkLabel(c.id),times:c.times})),...SKILL_CHECK_CATALOG.filter(c=>c.id!=="initiative").map(c=>({...c,label:checkLabel(c.id),times:[checkTime(c.id)].filter(Boolean)})),...data.custom.map(c=>({...c,homebrew:true}))];
 const rows=defs.map(c=>{
   const row=data.rows[c.id]??{},applies=row.applies===true,mod=int(row.mod),bonus=applies?data.groups[c.group]:0;
   const parts=[{label:"Group bonus",value:bonus,kind:"player"},{label:"Check modifier",value:mod,kind:"player"}].filter(p=>p.value!==0);
   const value=bonus+mod;
   return {...c,reference:c.homebrew?{icon:"dice",purpose:c.purpose||"GM-defined check.",classes:"Not class-based",timing:c.timing||"GM adjudicates",restrictions:c.restrictions||"GM adjudicates",source:"Homebrew"}:checkReference(c.id),applies,mod,bonus,parts,value,valueText:signed(value),fixed:7+value,formula:rollFormula(parts),calc:calcText(parts)};
 });
 return {data,editable,title:npc?"NPC Rolls":"Creature Rolls",groups:CREATURE_GROUPS.map(key=>({key,label:key==="creature"?(npc?"NPC Rolls":"Creature Rolls"):checkLabel(key),bonus:data.groups[key],rows:rows.filter(r=>r.group===key)})),rows};
}
