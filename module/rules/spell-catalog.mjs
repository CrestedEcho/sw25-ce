/** Detect the known old CE export's Lv1 placeholder only when a repaired
 * installed catalog proves identity. Never mutate documents or infer identity
 * from a name alone; a user can explicitly retain an intentional Lv1 custom copy. */
import {canonicalSpellSchool,spellLevelOf} from "./spell-school.mjs";

const SYS="sw25-ce";
// Testing-channel packaging rewrites whole namespace literals; build the
// old stable names from pieces so migrated stable provenance still resolves.
const LEGACY_MODULE=["sw25","compendium"].join("-");
const LEGACY_SYS=["sw25","ce"].join("-");
const MODULE_IDS=new Set([LEGACY_MODULE,LEGACY_MODULE+"-test"]);
const refParts=uuid=>String(uuid??"").match(/^Compendium\.([^.]+)\.sw-spells\.Item\.([^.]+)$/);
const ownerFlags=d=>d?.flags?.[SYS]?.data?d.flags[SYS]:d?.flags?.[LEGACY_SYS]??{};
const flags=d=>ownerFlags(d).data??{};
const school=d=>canonicalSpellSchool({...d,flags:{...d.flags,[SYS]:ownerFlags(d)}});
const identityKeys=["slug","name","school","source","level"];
const equalIdentity=(a,b)=>a?.name===b?.name&&identityKeys.every(k=>flags(a)[k]!=null&&flags(a)[k]===flags(b)[k]);
const isCanonical=d=>{
 const r=refParts(d?.uuid);
 return !!r&&MODULE_IDS.has(r[1])&&r[2]===String(d._id??d.id??r[2])&&
  Number.isInteger(flags(d).level)&&flags(d).level>1&&spellLevelOf(d)===flags(d).level;
};
const sourceId=d=>{
 const refs=[d?.uuid,d?._stats?.compendiumSource,d?.flags?.core?.sourceId].map(refParts).filter(Boolean);
 const valid=refs.filter(r=>r[1]==="world"||MODULE_IDS.has(r[1]));
 // If multiple recorded origins disagree, there is no safe identity match.
 return new Set(valid.map(r=>r[2])).size===1?valid[0][2]:null;
};

/** Return the repaired module document proving the same stale Lv1 source. */
export function staleSpellCatalogMatch(doc, docs=[]) {
 if(!doc||Number(doc.system?.level)!==1||(doc.flags?.[SYS]?.sbSpellLevelOverride===true||doc.flags?.[LEGACY_SYS]?.sbSpellLevelOverride===true)) return null;
 const id=sourceId(doc); if(!id) return null;
 const candidates=docs instanceof Map?(docs.get(id)??[]):docs;
 return candidates.find(d=>isCanonical(d)&&refParts(d.uuid)[2]===id&&equalIdentity(doc,d)&&
   school(doc)===school(d))??null;
}
/** A stale owned/legacy record is a visible reference, not an eligible native
 * cast source. Its exact repaired module copy remains an eligible candidate
 * at the correct profile level. */
export const eligibleSpellDocs=(docs=[])=>{
 const index=new Map();
 for(const d of docs) if(isCanonical(d)) {
   const id=refParts(d.uuid)[2];
   if(!index.has(id))index.set(id,[]);
   index.get(id).push(d);
 }
 return docs.filter(d=>!staleSpellCatalogMatch(d,index));
};
export function spellCatalogReview(doc,docs=[]) {
 const canonical=staleSpellCatalogMatch(doc,docs);
 return canonical?{nativeLevel:spellLevelOf(doc),canonicalLevel:spellLevelOf(canonical),canonicalUuid:canonical.uuid}:null;
}
