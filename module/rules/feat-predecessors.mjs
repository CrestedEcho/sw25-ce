/** Display-only reference for the earlier ranks of a combat feat.
 * The existing progression table identifies actual replacements (not arbitrary
 * names ending in II). Never grant, equip, or apply a predecessor's rules.
 */
import { REPLACEMENTS, featLabel, featSlug } from "./feat-progression.mjs";
const SYS="sw25-ce", CONTENT="sw25-compendium";
const previous=new Map(Object.entries(REPLACEMENTS).map(([slug,r])=>[r.next,slug]));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function predecessorSlugs(item){
  if(item?.type!=="combatability"||item.flags?.[globalThis.game?.system?.id??SYS]?.homebrew)return [];
  const result=[],seen=new Set([featSlug(item)]);
  let key=previous.get(featSlug(item));
  while(key&&!seen.has(key)){result.push(key);seen.add(key);key=previous.get(key);}
  return result;
}
export function featReferencePacks(systemId=globalThis.game?.system?.id??SYS){
  if(![SYS.replace(/-test$/,""),SYS.replace(/-test$/,"")+"-test"].includes(systemId))return [];
  const suffix=systemId.endsWith("-test")?"-test":"";
  return [CONTENT.replace(/-test$/,"")+suffix+".sw-feats",systemId+".sw25-feats"];
}
function canRead(doc,user){
  return !!doc&&(user?.isGM||doc.visible!==false&&(!doc.testUserPermission||doc.testUserPermission(user,"LIMITED")));
}
/** Retain only visible text from the existing compendium description. Never
 * render a hidden secret block, inline roll, macro, or active effect. */
export function referenceText(html){
  if(globalThis.DOMParser){
    const doc=new DOMParser().parseFromString(String(html??""),"text/html");
    doc.querySelectorAll("script,style,template,.secret,[data-visibility='gm']").forEach(e=>e.remove());
    doc.querySelectorAll("p,div,li,br,blockquote,tr").forEach(e=>e.append(" "));
    return doc.body.textContent.replace(/\s+/g," ").trim();
  }
  return String(html??"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
}
const normalize=s=>String(s??"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
export async function featPredecessors(item,{packs=globalThis.game?.packs,systemId=globalThis.game?.system?.id??SYS,user=globalThis.game?.user}={}){
  const slugs=predecessorSlugs(item);
  if(!slugs.length)return [];
  const resolved=new Map();
  for(const id of featReferencePacks(systemId)){
    const pack=packs?.get?.(id);
    if(!pack||pack.documentName!=="Item"||pack.visible===false)continue;
    try{
      const index=await pack.getIndex({fields:["type",`flags.${systemId}.slug`]});
      const idx=Array.from(index?.contents??index??[]);
      await Promise.all(slugs.filter(slug=>!resolved.has(slug)).map(async slug=>{
        const hits=idx.filter(e=>e.type==="combatability"&&(e.flags?.[systemId]?.slug?e.flags[systemId].slug===slug:normalize(e.name)===slug));
        if(hits.length!==1)return;
        const doc=await pack.getDocument(hits[0]._id);
        if(!canRead(doc,user)||doc.type!=="combatability"||doc.system?.secret||normalize(doc.flags?.[systemId]?.slug??doc.name)!==slug)return;
        const desc=referenceText(doc.system?.description)||referenceText(doc.system?.overview);
        if(!desc)return;
        const f=doc.flags?.[systemId]??{};
        resolved.set(slug,{name:doc.name,description:desc,source:f.source??f.data?.source??""});
      }));
    }catch(e){console.warn("sw25 | previous feat reference unavailable",id,e);}
  }
  return slugs.map(slug=>resolved.get(slug)??{name:featLabel(slug),missing:true});
}
export function previousFeatHTML(rows=[]){
  return rows.map(r=>`<details class="sw25-prev-feat"><summary>Previous version: ${esc(r.name)}</summary><div>${r.missing?"<p>Previous version not available in your feat compendiums.</p>":`<p>${esc(r.description)}</p>${r.source?`<small>${esc(r.source)}</small>`:""}`}</div></details>`).join("");
}
