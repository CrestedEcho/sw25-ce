/** Shared native default PC checks; NPC/monster checks remain in their stat block. */
export function defaultCheckData(actor,localize=k=>k) {
  if(actor?.type!=="character") return [];
  const entries=[["ResVit","adv","vit"],["ResMnd","adv","mnd"],["Init","",""],["MKnow","",""]];
  const existing=[...(actor.items??[])].filter(i=>i.type==="check");
  return entries.map(([key,checkskill,checkabi])=>({
    name:localize(`SW25.Config.${key}`),type:"check",
    system:{description:"",checkskill,checkabi,showbtcheck:true}
  })).filter(d=>!existing.some(i=>i.name===d.name));
}
const inflight=new WeakMap();
/** Idempotent per actor instance; preserve any previously configured checks. */
export function ensureDefaultChecks(actor,{localize=k=>globalThis.game.i18n.localize(k),user=globalThis.game?.user}={}) {
  if(actor?.type!=="character") return Promise.resolve([]);
  if(!actor.isOwner && !user?.isGM) return Promise.reject(new Error("Character owner permission is required to create default checks."));
  if(inflight.has(actor)) return inflight.get(actor);
  // Start after the map is populated so concurrent callers share the same creation.
  const task=Promise.resolve().then(()=>{
    const data=defaultCheckData(actor,localize);
    return data.length?actor.createEmbeddedDocuments("Item",data,{sw25Slot:true}):[];
  }).finally(()=>inflight.delete(actor));
  inflight.set(actor,task);
  return task;
}
