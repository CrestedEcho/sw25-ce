/** Resolve a deity against the active CE channel's own journal packs.
 * The optional content pack is a fallback, never a source of extra class choices.
 * Do not search arbitrary world/third-party packs or the other release channel.
 */
import { GOD_RANKS } from "./spell-cast.mjs";
const SYS="sw25-ce";
const CONTENT="sw25-compendium";
const eligible=new Set(["canon","canon-supplement"]);
const normalized=s=>String(s??"").trim().toLowerCase();

/** Works in both source and staged (testing namespace-rewritten) copies. */
export function deityPackIds(systemId=globalThis.game?.system?.id??SYS){
  const suffix=String(systemId).endsWith("-test")?"-test":"";
  if(systemId!==SYS.replace(/-test$/,"")+suffix)return [];
  return [`${systemId}.sw25-gods`,`${CONTENT.replace(/-test$/,"")}${suffix}.sw-gods`];
}

/** Read only named expected packs. Fresh indexes avoid indefinitely caching a
 * missing deity when a content module is installed or the journal metadata changes.
 */
export async function deityIndexes({packs=globalThis.game?.packs,systemId=globalThis.game?.system?.id??SYS}={}){
  const indexes=[];
  for(const id of deityPackIds(systemId)){
    const pack=packs?.get?.(id);
    if(!pack||pack.documentName!=="JournalEntry")continue;
    try{
      const idx=await pack.getIndex({fields:[`flags.${systemId}.slug`,`flags.${systemId}.rank`,`flags.${systemId}.data.canonicalStatus`]});
      indexes.push(Array.from(idx?.contents??idx??[]));
    }catch(e){
      // Optional compendium may be unavailable to this client. Defer to the
      // manual rank selection rather than blocking class selection or casting.
      console.warn("Unable to read deity index",id,e);
    }
  }
  return {systemId,indexes};
}

/** Exact slug wins over display name; same-pack ambiguous matches are not
 * guessed. Higher-priority records cannot be overridden by lower packs.
 * Historic canonical records without a status flag remain compatible. */
export function lookupDeity(slug,{systemId=SYS,indexes=[]}={}){
  const key=normalized(slug);
  if(!key)return null;
  for(const idx of indexes){
    const meta=e=>e.flags?.[systemId]??{};
    const slugMatches=idx.filter(e=>normalized(meta(e).slug)===key);
    const matches=slugMatches.length?slugMatches:idx.filter(e=>meta(e).slug&&normalized(e.name)===key);
    if(matches.length===0)continue;
    if(matches.length!==1)return null;
    const e=matches[0], f=meta(e), classification=normalized(f.data?.canonicalStatus);
    if(classification&&!eligible.has(classification))return null;
    const rank=normalized(f.rank);
    if(!GOD_RANKS.includes(rank))return null;
    return {slug:f.slug,name:e.name,rank};
  }
  return null;
}

export async function deityFor(slug,options){
  if(!normalized(slug))return null;
  return lookupDeity(slug,await deityIndexes(options));
}

/** Decorate the existing class-grant options and never add options. */
export async function labelDeityChoices(options,config){
  const indexes=await deityIndexes(config);
  return options.map(o=>{
    const deity=lookupDeity(o.id,indexes);
    return deity?{...o,label:`${deity.name} (${deity.rank})`}:o;
  });
}
