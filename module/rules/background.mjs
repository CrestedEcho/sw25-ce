/** Race-specific birth backgrounds are creation-time data, not effects.
 * Existing characters only record a background reference; no XP or class reset.
 * Native CE counts all class costs cumulatively, so total XP = unspent + granted cost.
 */
import { cumulativeClassXp } from "./character-rules.mjs";
const FLAG="sw25-ce";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=s=>String(s??"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const keys={skill:["dex","agi"],body:["str","vit"],mind:["int","mnd"]};
const integer=(n,min,max)=>n!==""&&n!=null&&typeof n!=="boolean"&&Number.isInteger(Number(n))&&Number(n)>=min&&Number(n)<=max;
export function backgroundDefinition(item){
 const s=item?.system??{};
 if(item?.type!=="background"||!s.birthId||!s.raceName||!integer(s.unspentXp,0,100000)||!Array.isArray(s.classOptions)||!s.classOptions.length)throw Error("Background data is incomplete.");
 const bases=Object.fromEntries(Object.keys(keys).map(k=>{const v=s.base?.[k];if(integer(v,0,40))return [k,Number(v)];if(/^2d6?$/.test(String(v)))return [k,"2d6"];throw Error("Unsupported "+k+" base value.");}));
 const classOptions=s.classOptions.map(opt=>{
  if(!Array.isArray(opt))throw Error("Invalid class option.");
  const seen=new Set();return opt.map(c=>{if(!c?.name||!integer(c.level,1,1)||seen.has(norm(c.name)))throw Error("Invalid starting class.");seen.add(norm(c.name));return {name:String(c.name),uuid:String(c.uuid??""),level:1};});
 });
 return {id:s.birthId,title:s.title||item.name,raceName:s.raceName,raceKeys:[norm(s.raceName),...(Array.isArray(s.raceKeys)?s.raceKeys.map(norm):[])],base:bases,unspentXp:Number(s.unspentXp),classOptions,status:s.status??"",source:s.source||s.table||""};
}
export function backgroundRaceMatches(actor,d){
 const race=Array.from(actor.items??[]).find(i=>i.type==="race");
 const names=(race?[race.flags?.[FLAG]?.slug,race.name]:[actor.system?.race]).filter(Boolean).map(norm);
 return names.some(n=>d.raceKeys.includes(n));
}
export function backgroundCanApply(actor){
 const s=actor?.system??{};
 return actor?.type==="character"&&![...actor.items].some(i=>i.type==="skill"||i.type==="background")&&
 !String(s.attributes?.born??"").trim()&&Number(s.attributes?.fumble??0)===0&&
 (!Number(s.attributes?.totalexp)||Number(s.attributes.totalexp)===3000)&&
 !Object.values(s.abilities??{}).some(a=>Number(a?.valuegrowth)>0||String(a?.racevalue??"").trim()!=="");
}
export function backgroundActorPatch(def,bases,classes){
 let grantedCost=0;
 for(const c of classes){const table=String(c.system?.exptable??"").toUpperCase();if(!["A","B"].includes(table))throw Error("Unknown XP table for "+c.name);grantedCost+=cumulativeClassXp(table,1);}
 const patch={"system.attributes.born":def.title,"system.attributes.totalexp":def.unspentXp+grantedCost};
 for(const [k,a] of Object.entries(keys)){const val=bases[k];if(!integer(val,0,40))throw Error("Invalid creation base "+k);for(const ability of a)patch["system.abilities."+ability+".racevalue"]=Number(val);}
 return patch;
}
const locks=new Set();
function clone(doc){const data=doc.toObject?.()??structuredClone(doc);delete data._id;delete data.folder;delete data._stats;return data;}
async function resolveClass(c){
 if(!c.uuid)return null;
 const doc=await fromUuid(c.uuid);
 if(doc?.type!=="skill"||norm(doc.name)!==norm(c.name))return null;
 return doc;
}
export async function handleBackgroundDrop(actor,item){
 if(item?.type!=="background")return false;
 if(!actor?.isOwner||actor.type!=="character")throw Error("Birth backgrounds are for owned player characters.");
 if(locks.has(actor.uuid))return true;
 locks.add(actor.uuid);
 try{
 const def=backgroundDefinition(item),matches=backgroundRaceMatches(actor,def),fresh=backgroundCanApply(actor);
 const old=[...actor.items].filter(i=>i.type==="background");
 const referenceOnly=!matches||!fresh||def.status!=="2.5";
 const Dialog=foundry.applications.api.DialogV2;
 if(referenceOnly){
  const reason=!matches?"The character's race does not match this background.":!fresh?"This character already has creation data or progression.":"This is a legacy/reference background and needs GM review.";
  if(!await Dialog.confirm({window:{title:"Record background only?"},content:`<p>${esc(reason)}</p><p>Record ${esc(def.title)} as a reference without changing ability scores, starting classes or XP?</p>`,rejectClose:false}))return true;
  if(!actor.isOwner)return true;
  const data=clone(item);data.flags??={};data.flags[FLAG]={...data.flags[FLAG],backgroundReferenceOnly:true,backgroundApplied:false};const created=await actor.createEmbeddedDocuments("Item",[data],{sw25Background:true});
  try{await actor.update({"system.attributes.born":def.title});}catch(e){await actor.deleteEmbeddedDocuments("Item",created.map(i=>i.id));throw e;}
  if(old.length)await actor.deleteEmbeddedDocuments("Item",old.map(i=>i.id),{sw25Background:true});
  return true;
 }
 const options=def.classOptions.map((cs,i)=>`<option value="${i}">${esc(cs.map(c=>c.name+" Lv. 1").join(" + ")||"No starting classes")}</option>`).join("");
 const choice=await Dialog.prompt({window:{title:"Apply birth background"},content:`<p><b>${esc(def.title)}</b> · ${esc(def.raceName)}</p><p>Technique ${esc(def.base.skill)} · Body ${esc(def.base.body)} · Mind ${esc(def.base.mind)}</p><p>${def.unspentXp} unspent XP plus the cost of the granted starting classes. A–F rolls, equipment, and other items are unchanged.</p><label>Starting classes <select name="option">${options}</select></label>`,ok:{label:"Apply to new character",callback:(_e,b)=>Number(b.form.elements.option.value)},rejectClose:false}).catch(()=>null);
 if(choice==null)return true;
 if(!actor.isOwner||!backgroundCanApply(actor)||!backgroundRaceMatches(actor,def))throw Error("Character changed while choosing. Reopen the background.");
 if(!Number.isInteger(choice)||!def.classOptions[choice])throw Error("Choose a class option.");
 const docs=await Promise.all(def.classOptions[choice].map(resolveClass));
 if(docs.some(x=>!x))throw Error("A required starting class is missing. Update the matching compendium; no data was changed.");
 const bases={...def.base};
 for(const k of Object.keys(bases))if(bases[k]==="2d6"){const r=await new Roll("2d6").evaluate();bases[k]=r.total;await r.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:"Background "+k+" roll"});}
 const patch=backgroundActorPatch(def,bases,docs);
 if(!actor.isOwner||!backgroundCanApply(actor)||!backgroundRaceMatches(actor,def))throw Error("Character changed before applying.");
 const data=clone(item);data.flags??={};data.flags[FLAG]={...data.flags[FLAG],backgroundChoice:choice,backgroundApplied:true,backgroundReferenceOnly:false};
 const cs=docs.map(c=>{const src=clone(c);src.system.skilllevel=1;src.flags??={};src.flags[FLAG]={...src.flags[FLAG],startingBackground:def.id};return src;});
 const created=await actor.createEmbeddedDocuments("Item",[data,...cs],{sw25Background:true});
 try{await actor.update(patch);}catch(e){await actor.deleteEmbeddedDocuments("Item",created.map(i=>i.id),{sw25Background:true});throw e;}
 ui.notifications?.info("Applied "+def.title+"; roll A–F and finish character creation as needed.");
 return true;
 }finally{locks.delete(actor.uuid);}
}
