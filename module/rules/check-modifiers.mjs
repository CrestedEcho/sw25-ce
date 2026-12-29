/** Native AE named-check keys. Prefixes distinguish the two sheet cards from
 * historical unprefixed ID/display-name effects. Each distinct stored key is
 * counted once; two separately authored matching effects remain additive. */
const ROOT="system.effect.checkinputmod.";
const n=v=>Number.isFinite(Number(v))?Number(v):0;
export const NAMED_CHECK_PREFIX=ROOT;
export const stableCheckKey=(id,scope="skill")=>ROOT+scope+"-"+id;
export function checkAliasKeys({id,label,scope="skill",legacyLabel=null}={}){
  return [...new Set([id?scope+"-"+id:null,label,legacyLabel,id].filter(k=>typeof k==="string"&&k))];
}
export function matchingCheckChanges(byName={},options={}){
  return checkAliasKeys(options).filter(k=>Object.hasOwn(byName,k)&&n(byName[k])).map(k=>({key:ROOT+k,value:n(byName[k])}));
}
export function nativeCheckNameChanges(actorData,name){
  // Imported check Items use exact item names. Maintain that contract and
  // support stable skill/ID keys when the item's name has a matching slug.
  const id=String(name??"").trim().toLowerCase().replace(/\s+/g,"-");
  return matchingCheckChanges(actorData?.effect?.checkinputmod??{},{id,label:name,scope:"skill"});
}
export function namedCheckLabel(key){
  if(!String(key).startsWith(ROOT))return null;
  const raw=key.slice(ROOT.length), m=raw.match(/^(adv|skill)-(.+)$/);
  if(!m)return "Named check (legacy): "+raw;
  return (m[1]==="adv"?"Adventurer: ":"Skill: ")+m[2].split("-").filter(Boolean).map(s=>s[0].toUpperCase()+s.slice(1)).join(" ");
}
