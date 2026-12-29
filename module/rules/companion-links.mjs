/** Manual references to existing world Actors. These are organizational links,
 * not grants, contract rules, summons eligibility, ownership changes or new Actors. */
export const COMPANION_FLAG = "companionLinks";
const SYS = "sw25-ce";
export const COMPANION_GROUPS = Object.freeze([
  {id:"daemonologist", title:"Daemonologist", purpose:"Daemons & contracts", classes:["daemonologist","demonologist"]},
  {id:"conjurer", title:"Conjurer", purpose:"Golems & undead", classes:["conjurer"]},
  {id:"sorcerer", title:"Sorcerer", purpose:"Familiars & companions", classes:["sorcerer"]},
  {id:"rider", title:"Rider", purpose:"Mounts & companions", classes:["rider"]},
  {id:"fairy-tamer", title:"Fairy Tamer", purpose:"Summoned fairies", classes:["fairy-tamer","fairytamer"]},
  {id:"other", title:"Other companions", purpose:"Manually assigned allies & summons", classes:[]}
]);
const slug=x=>String(x??"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const worldActorPattern=/^Actor\.([A-Za-z0-9_-]{1,64})$/;
export const worldActorId=uuid=>worldActorPattern.exec(String(uuid??""))?.[1]??null;
export const isCompanionGroup=id=>COMPANION_GROUPS.some(g=>g.id===id);
export function normalizeCompanionLinks(raw=[]) {
  const list=Array.isArray(raw)?raw:[], seen=new Set(),out=[];
  for(const link of list){
    if(!isCompanionGroup(link?.group)||!worldActorId(link?.uuid))continue;
    const key=link.group+"|"+link.uuid;
    if(seen.has(key))continue;seen.add(key);
    // Store only canonical references, never a snapshot of stats or a private name.
    out.push({group:link.group,uuid:link.uuid});
  }
  return out;
}
export const companionLinks=actor=>normalizeCompanionLinks(actor?.getFlag?.(SYS,COMPANION_FLAG)??actor?.flags?.[SYS]?.[COMPANION_FLAG]);
export function companionGroups(items=[],links=[],{editing=false}={}){
  const classes=Array.from(items??[]).filter(i=>i?.type==="skill"&&Number(i.system?.skilllevel)>0)
    .flatMap(i=>[slug(i.name),slug(i.flags?.[SYS]?.slug)]);
  const saved=normalizeCompanionLinks(links);
  return COMPANION_GROUPS.map(g=>{
    const learned=g.classes.some(c=>classes.includes(c)), linked=saved.filter(i=>i.group===g.id);
    return {...g,learned,links:linked,visible:learned||linked.length>0||g.id==="other"};
  }).filter(g=>g.visible);
}
export function addCompanionLink(links,group,uuid){
  if(!isCompanionGroup(group)||!worldActorId(uuid))return {ok:false,reason:"Drop an existing world Actor from the Actors directory.",links:normalizeCompanionLinks(links)};
  const old=normalizeCompanionLinks(links);
  if(old.some(l=>l.group===group&&l.uuid===uuid))return {ok:true,changed:false,links:old};
  return {ok:true,changed:true,links:[...old,{group,uuid}]};
}
export const removeCompanionLink=(links,group,uuid)=>normalizeCompanionLinks(links).filter(l=>!(l.group===group&&l.uuid===uuid));
export function canViewCompanion(actor,user){
  return !!actor&&!!user&&actor.testUserPermission?.(user,"OBSERVER")===true;
}
export function canManageCompanions(actor,user,{editing=false,editable=false}={}){
  return actor?.type==="character"&&!!(actor.testUserPermission?.(user,"OWNER")&&editing&&editable);
}
/** Companions must belong to a real party player, not merely be GM-only or observable.
 * A GM may manage links for players, but never bypasses that target requirement. */
export function eligibleCompanion(actor,user,users){
  if(!actor||!user||!["npc","monster"].includes(actor.type)||!actor.testUserPermission?.(user,"OWNER"))return false;
  return Array.from(users?.values?.()??users??[]).some(u=>u&& !u.isGM && actor.testUserPermission?.(u,"OWNER")===true);
}
export function companionCandidates(actors,user,users){
  return Array.from(actors?.values?.()??actors??[]).filter(a=>resolveCompanion(a?.uuid,actors,user,users))
    .sort((a,b)=>String(a.name).localeCompare(String(b.name))||String(a.id).localeCompare(String(b.id)));
}
/** Only directory Actor documents; no compendium imports, synthetic tokens or new Actors. */
export function resolveCompanion(uuid,actors,user,users){
  const id=worldActorId(uuid),doc=id?actors?.get?.(id):null;
  if(!doc||doc.uuid!==uuid||doc.documentName!=="Actor"||doc.isToken||doc.pack||!eligibleCompanion(doc,user,users))return null;
  return doc;
}
const n=v=>v===undefined||v===null||v===""||!Number.isFinite(Number(v))?null:Number(v);
const fmt=(a,b)=>a==null?"—":b==null?String(a):a+"/"+b;
const pair=v=>n(v?.value??v);
/** Basic owner/GM-visible summary, never includes secrets, notes, loot, hidden weaknesses or skills.
 * Observers get public lore and level only; no privileged combat values in this preview. */
export function companionPreview(actor,user,{plainText=()=>""}={}){
  if(!canViewCompanion(actor,user))return null;
  const view={name:actor.name??"Actor",img:actor.img??"",type:actor.type??"Actor",stats:[],parts:[],lore:"",full:false};
  const s=actor.system??{},sb=s.sbView??s.sb;
  // Public lore and level may be read by observers. Hide HP, MP, parts and
  // other potentially sensitive combat details unless the user already owns the actor.
  view.lore=String(plainText(sb?.description??s.biography??s.description??"")??"").slice(0,600);
  if(!actor.testUserPermission?.(user,"OWNER")){
    const level=n(sb?.level??s.attributes?.advlevel?.value??s.monlevel);
    if(level!=null)view.stats.push({label:"Level",value:String(level)});
    return view;
  }
  view.full=true;
  const add=(label,v)=>{if(n(v)!=null)view.stats.push({label,value:String(v)});};
  if(sb&&(actor.type==="npc"||actor.type==="monster")){
    add("Level",sb.level??s.monlevel);
    add("Initiative",sb.initiative);
    add("Fortitude",pair(sb.fortitude));add("Willpower",pair(sb.willpower));
    add("Movement",sb.movement?.ground??sb.movementSpeed);
    const parts=Array.isArray(sb.parts)?sb.parts:[];
    view.parts=parts.slice(0,24).map(p=>({name:p.name||"Part",hp:fmt(n(p.hpValue??p.hp),n(p.hp)),mp:fmt(n(p.mpValue??p.mp),n(p.mp)),accuracy:pair(p.accuracy),evasion:pair(p.evasion),defense:n(p.defense)}));
  }else{
    add("Level",s.attributes?.advlevel?.value??s.monlevel);
    if(n(s.hp?.value)!=null)view.stats.push({label:"HP",value:fmt(n(s.hp.value),n(s.hp.max))});
    if(n(s.mp?.value)!=null)view.stats.push({label:"MP",value:fmt(n(s.mp.value),n(s.mp.max))});
    add("Evasion",s.dodgebase);add("Defense",s.attributes?.protectionpoint??s.pp);
    add("Movement",s.attributes?.move?.normal);
  }
  return view;
}
