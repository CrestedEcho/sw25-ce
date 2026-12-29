/** Manual references to existing world Actors. These are organizational links,
 * not grants, contract rules, summons eligibility, ownership changes or new Actors. */
export const COMPANION_FLAG = "companionLinks";
export const COMPANION_CLASS_FLAG = "companionSection";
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
const customGroupPattern=/^class-[A-Za-z0-9_-]{1,64}$/;
export const isCompanionGroup=id=>COMPANION_GROUPS.some(g=>g.id===id)||typeof id==="string"&&customGroupPattern.test(id);
const clean=(v,max)=>typeof v==="string"?v.trim().replace(/\s+/g," ").slice(0,max):"";
export function normalizeCompanionSection(raw={}){
  const mode=["default","enabled","separate","disabled"].includes(raw?.mode)?raw.mode:"default";
  const minLevel=Math.max(1,Math.min(20,Math.floor(Number(raw?.minLevel)||1)));
  return {mode,title:clean(raw?.title,80),purpose:clean(raw?.purpose,160),minLevel};
}
export function defaultCompanionGroup(item){
  if(item?.type!=="skill")return null;
  const ids=[slug(item.name),slug(item.flags?.[SYS]?.slug)];
  return COMPANION_GROUPS.find(g=>g.id!=="other"&&g.classes.some(c=>ids.includes(c)))??null;
}
export const companionSectionConfig=item=>normalizeCompanionSection(item?.getFlag?.(SYS,COMPANION_CLASS_FLAG)??item?.flags?.[SYS]?.[COMPANION_CLASS_FLAG]);
/** A built-in group keeps its historical id. Independent custom sections use the
 * embedded class Item id, so renaming a class/title cannot orphan its links and
 * separate copies of the same class do not accidentally share a group. */
export function classCompanionDefinition(item){
  if(item?.type!=="skill")return null;
  const base=defaultCompanionGroup(item),cfg=companionSectionConfig(item);
  if(cfg.mode==="default"&&!base)return null;
  const customId="class-"+String(item.id??item._id??"");
  const identity=cfg.mode==="separate"||!base?customId:base.id;
  if(!isCompanionGroup(identity))return null;
  const enabled=cfg.mode!=="disabled";
  const minLevel=cfg.mode==="default"?1:cfg.minLevel;
  const level=Math.max(0,Number(item.system?.skilllevel)||0);
  const title=cfg.mode==="default"?base.title:cfg.title||base?.title||item.name+" companions";
  const purpose=cfg.mode==="default"?base.purpose:cfg.purpose||base?.purpose||item.name||"Linked actors";
  return {id:identity,title,purpose,enabled,minLevel,level,learned:enabled&&level>=minLevel,classes:base?.classes??[],className:item.name};
}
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
  const saved=normalizeCompanionLinks(links),defs=new Map();
  const all=Array.from(items??[]).filter(i=>i?.type==="skill");
  for(const item of all){
    const def=classCompanionDefinition(item);
    if(!def)continue;
    const prev=defs.get(def.id);
    // If duplicate legacy classes refer to the same built-in category, prefer
    // an eligible class rather than accidentally disabling a valid section.
    if(!prev||def.learned&&!prev.learned||def.learned===prev.learned&&def.level>prev.level)defs.set(def.id,def);
  }
  const ordered=[...COMPANION_GROUPS.filter(g=>g.id!=="other").map(g=>defs.get(g.id)??{...g,enabled:false,minLevel:1,level:0,learned:false}),
    ...[...defs.values()].filter(g=>customGroupPattern.test(g.id)),
    ...[...new Set(saved.map(l=>l.group))].filter(id=>customGroupPattern.test(id)&&!defs.has(id)).map(id=>({id,title:"Former class companions",purpose:"Previous class or configuration",enabled:false,level:0,minLevel:1,learned:false})),
    {...COMPANION_GROUPS.find(g=>g.id==="other"),enabled:true,learned:true,minLevel:0,level:0}];
  return ordered.map(g=>{
    const linked=saved.filter(i=>i.group===g.id),visible=g.id==="other"||g.enabled&&g.level>0||linked.length>0;
    return {...g,links:linked,visible,canLink:g.learned,reason:g.learned?"":!g.enabled?"Class section disabled or no longer present. Existing links preserved.":`Available at class level ${g.minLevel}. Existing links preserved.`};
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
