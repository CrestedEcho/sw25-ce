/** Explicit resolution profiles for the canonical CE spell catalog. This is
 * a small data dispatch layer over existing Power, HP/MP and Active Effects
 * workflows, not a spell-specific scripting engine. Edited/custom records
 * keep their authored mechanics. */
import {SPELL_RESOLUTION_REGISTRY} from "../data/spell-resolution-registry.mjs";
const SYS="sw25-ce";
function fingerprint(s){
  let h=2166136261;
  for(const ch of String(s??""))h=Math.imul(h^ch.codePointAt(0),16777619)>>>0;
  return h.toString(16).padStart(8,"0");
}
function statusFingerprint(s){
  const st=s.status??{};
  return fingerprint(JSON.stringify([st.id||"",st.label||"",Math.trunc(Number(st.rounds)||0),!!st.review,Array.from(st.changes??[]).map(c=>[c.key,Number(c.value)])]));
}
function rawPower(s){
  const p=s.power;
  return p&&typeof p==="object"?p.rate??p.value??null:s.usepower&&p!=null&&p!==""?Number(p):null;
}
export function spellResolution(item={}){
  if(item.type!=="spell")return null;
  const f=item.flags?.[SYS]??{},d=f.data??{},s=item._source?.system??item.system??{};
  if(f.homebrew||!f.slug||!d.name||!d.source||d.name!==item.name)return null;
  const p=SPELL_RESOLUTION_REGISTRY[f.slug];
  if(!p||p.name!==item.name||fingerprint([d.name,d.source,d.summary??"",d.description??""].join("\n"))!==p.sig)return null;
  // Explicitly edited descriptions, effects, or Power values remain authored,
  // not silently overwritten. Existing exact catalog copies need no migration.
  if(fingerprint(s.description??"")!==p.desc||statusFingerprint(s)!==p.statusSig||rawPower(s)!==p.baseRate)return null;
  if(Array.from(item.effects??[]).length)return null;
  return p;
}
export const numericResolution=p=>p?.mode==="power"||p?.mode==="fixed";
const norm=s=>String(s??"").trim().toLowerCase().replace(/[^a-z]/g,"");
const knownLiving=new Set(["humanoid","barbarous","animal","plant","mythicalbeast","mythical","daemon","demon","fairy","fae","beast","human"]);
/** A common creature-category gate for standard healing and anti-Undead
 * spells. Unknown stat-block categories are not guessed from actor names. */
export function creatureDisposition(actor){
  const s=actor?.system??{},sb=s.sb??{},v=s.sbView??{};
  const category=norm(v.monsterType||sb.monsterType||s.monsterType),race=norm(sb.race||s.race);
  for(const k of [category,race]){
    if(k==="undead"||k==="revenant")return "undead";
    if(["construct","golem","magitech","magitechangel"].includes(k))return "construct";
  }
  if(actor?.type==="character"||actor?.type==="npc"&&!category||knownLiving.has(category))return "living";
  return "unknown";
}
export function spellRecipientKind(info={},actor){
  const p=info.resolution,kind=p?.kind??(info.heal?"heal":"magic"),policy=p?.targetPolicy;
  if(!policy)return {eligible:true,kind};
  const category=creatureDisposition(actor);
  if(category==="unknown")return {eligible:false,reason:"Creature classification unknown; resolve manually."};
  if(policy==="undead")return category==="undead"?{eligible:true,kind}:{eligible:false,reason:"Only Undead are eligible."};
  if(policy==="not-undead")return category!=="undead"?{eligible:true,kind}:{eligible:false,reason:"Undead are not eligible."};
  if(policy==="living")return category==="living"?{eligible:true,kind}:{eligible:false,reason:"Only living recipients are eligible."};
  if(policy==="cure"){
    if(category==="construct")return {eligible:false,reason:"Constructs and Magitech are not eligible."};
    return {eligible:true,kind:category==="undead"?"magic":"heal"};
  }
  return {eligible:true,kind};
}
export function spellEffectEligible(info={},actor){return !info.resolution?.pcOnlyEffect||actor?.type==="character";}
export function spellResolutionNote(info={}){
  const p=info.resolution;
  if(!p)return "";
  if(p.mode==="manual")return "Resolve manually.";
  if(p.mode==="track")return "Resolve manually; duration tracking is available.";
  if(p.mode==="deferred")return "Prepared ammunition: resolve the gun attack first.";
  return p.note??"";
}
