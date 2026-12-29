/** Existing Actor references and explicit native v14 token placement.
 * No socket/GM proxy, actor cloning, scene activation, automatic MP or rule automation. */
import {COMPANION_FLAG,companionLinks,companionGroups,addCompanionLink,removeCompanionLink,resolveCompanion,canManageCompanions,companionPreview,isCompanionGroup,worldActorId,companionCandidates} from "../rules/companion-links.mjs";
const SYS="sw25-ce",REQUEST_FLAG="companionPlacementRequest";
const defaults=()=>({game:globalThis.game,canvas:globalThis.canvas,config:globalThis.CONFIG,notify:globalThis.ui?.notifications,Chat:globalThis.ChatMessage});
const warn=(env,msg)=>{env.notify?.warn?.(msg);return {ok:false,reason:msg};};
const actorOwner=(a,user)=>!!a?.testUserPermission?.(user,"OWNER");
function manageAllowed(sheet,env){return canManageCompanions(sheet.actor,env.game?.user,{editing:!!sheet.actor.system?.isEdit,editable:!!sheet.isEditable});}
function validGroup(sheet,group){
  return isCompanionGroup(group)&&companionGroups(sheet.actor?.items,companionLinks(sheet.actor),{editing:true}).some(g=>g.id===group&&g.canLink);
}
/** Called by the actor sheet's capture-phase drop router before core dispatch.
 * null means it wasn't our drop zone. Any actual drop in this section is consumed. */
export async function handleCompanionDrop(sheet,event,data,env=defaults()){
  const group=event.target?.closest?.("[data-sw-companion-drop]")?.dataset.swCompanionDrop;
  if(!group)return null;
  if(!manageAllowed(sheet,env))return warn(env,"Switch to Edit mode on a character you own to link companions.");
  if(!validGroup(sheet,group))return warn(env,"That companion category is not available.");
  if(data?.type!=="Actor"||!worldActorId(data.uuid))return warn(env,"Drop an existing Actor from the Actors directory (not an Item, compendium or placed token).");
  return linkCompanion(sheet,group,data.uuid,env);
}
export async function linkCompanion(sheet,group,uuid,env=defaults()){
  if(!manageAllowed(sheet,env))return warn(env,"Switch to Edit mode on a character you own to link companions.");
  if(!validGroup(sheet,group))return warn(env,"That companion category is not available.");
  const actor=resolveCompanion(uuid,env.game?.actors,env.game?.user,env.game?.users);
  if(!actor)return warn(env,"Choose an existing world NPC or monster owned by a non-GM player. Players must also own the actor themselves.");
  if(actor.id===sheet.actor.id||actor.uuid===sheet.actor.uuid)return warn(env,"A character cannot link itself as a companion.");
  const plan=addCompanionLink(companionLinks(sheet.actor),group,actor.uuid);
  if(!plan.ok)return warn(env,plan.reason);
  if(!plan.changed){env.notify?.info?.("This actor is already linked in that category.");return {ok:true,changed:false};}
  await sheet.actor.setFlag(SYS,COMPANION_FLAG,plan.links);
  // Only the owning character's reference list is modified. No changes to target Actor.
  sheet.render?.(false);
  return {ok:true,changed:true};
}
export async function unlinkCompanion(sheet,group,uuid,env=defaults()){
  if(!manageAllowed(sheet,env))return warn(env,"Switch to Edit mode on a character you own to remove companion links.");
  const curr=companionLinks(sheet.actor),next=removeCompanionLink(curr,group,uuid);
  if(next.length===curr.length)return {ok:true,changed:false};
  await sheet.actor.setFlag(SYS,COMPANION_FLAG,next);
  sheet.render?.(false);
  return {ok:true,changed:true};
}
const linkedTarget=(sheet,group,uuid,env,user=env.game?.user)=>companionLinks(sheet.actor).some(l=>l.group===group&&l.uuid===uuid)?resolveCompanion(uuid,env.game?.actors,user,env.game?.users):null;
export async function openCompanion(sheet,group,uuid,env=defaults()){
  const target=linkedTarget(sheet,group,uuid,env);
  if(!target)return warn(env,"The linked actor is unavailable. It may have been deleted or its permissions changed.");
  target.sheet?.render(true);
  return {ok:true};
}
function placementStatus(sheet,group,uuid,env,{scene=null,levelId=null,token=null,data=null,validateRequest=null}={}){
  const user=env.game?.user,c=env.canvas,current=c?.scene;
  if(!actorOwner(sheet.actor,user)||!sheet.isEditable)return {ok:false,reason:"Only an owner of this character may summon its linked actors."};
  if(!validGroup(sheet,group))return {ok:false,reason:"This companion section is disabled or its required class level has not been reached."};
  const source=linkedTarget(sheet,group,uuid,env);
  if(!source)return {ok:false,reason:"The linked actor is missing or cannot be viewed."};
  // Control is never implicitly granted by a link. Direct placement requires normal actor ownership.
  if(!actorOwner(source,user))return {ok:false,reason:"You do not own the linked actor. Ask the GM to place it or assign its normal ownership."};
  if(!c?.ready||!current||typeof c.tokens?.placeTokens!=="function")return {ok:false,reason:"Open a scene on the canvas before summoning. Native v14 token placement is required."};
  if(scene&&(current.id!==scene.id||((c.level?.id??null)!==levelId)))return {ok:false,reason:"The viewed scene or level changed. Start placement again."};
  if(env.game?.paused&&!user?.isGM)return {ok:false,reason:"Players cannot create tokens while the game is paused."};
  if(env.config?.Token?.documentClass?.canUserCreate?.(user)!==true||user?.can?.("TOKEN_CREATE")===false)return {ok:false,reason:"Your Foundry role cannot create tokens."};
  if(token&&(token.parent?.id!==current.id||token.canUserModify?.(user,"create",data??token.toObject?.())!==true))return {ok:false,reason:"You do not have permission to create this token in the viewed scene."};
  if(validateRequest&&!validateRequest())return {ok:false,reason:"The GM request is no longer valid. No token was placed."};
  return {ok:true,source,scene:current,levelId:c.level?.id??null};
}
let placementBusy=false;
const requestLocks=new Set();
/** The user's button click starts an unsaved native preview. Clicking the canvas
 * confirms the position; Esc/right-click aborts. Native creation is permission checked. */
export async function summonCompanion(sheet,group,uuid,env=defaults(),{validateRequest=null}={}){
  if(placementBusy)return warn(env,"Finish or cancel the current token placement first.");
  const first=placementStatus(sheet,group,uuid,env,{validateRequest});
  if(!first.ok)return warn(env,first.reason);
  placementBusy=true;
  try{
    const {source,scene,levelId}=first;
    const token=await source.getTokenDocument(levelId?{level:levelId}:{},{parent:scene});
    const data=token?.toObject?.();
    if(!data||data.actorId!==source.id)return warn(env,"The actor's prototype token could not be prepared.");
    delete data._id; // native placement allocates a fresh Token id, not a new Actor.
    const check=placementStatus(sheet,group,uuid,env,{scene,levelId,token,data,validateRequest});
    if(!check.ok)return warn(env,check.reason);
    env.notify?.info?.("Place the companion on the map with a click. Right-click or Esc cancels. Move/minimize this sheet if needed.");
    const verify=doc=>{
      const d=doc?.toObject?.();
      const st=placementStatus(sheet,group,uuid,env,{scene,levelId,token:doc,data:d,validateRequest});
      if(!st.ok){warn(env,st.reason);return false;}
      if(!d||d.actorId!==st.source.id){warn(env,"Actor link changed during placement. Start again.");return false;}
      return true;
    };
    // Foundry v14 handles cursor positioning, rotation, snapping, cancel, and server authorization.
    const placed=await env.canvas.tokens.placeTokens([data],{
      create:false, preConfirm:({document})=>verify(document)
    });
    // create:false returns confirmed, unsaved TokenDocuments. Revalidate once more
    // before the normal scene create call (also works on v14.360 without preCommit).
    if(!Array.isArray(placed)||placed.length!==1)return {ok:true,placed:0};
    if(!verify(placed[0]))return {ok:false,placed:0};
    const final=placed[0].toObject();delete final._id;
    const saved=await scene.createEmbeddedDocuments("Token",[final]);
    return {ok:true,placed:Array.isArray(saved)?saved.length:0};
  }catch(err){
    console.warn("sw25 | linked companion placement failed",err);
    return warn(env,"Token placement failed. Check the actor and scene permissions and try again.");
  }finally{placementBusy=false;}
}
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const worldActor=(uuid,env)=>{const id=worldActorId(uuid),a=id?env.game?.actors?.get?.(id):null;return !!a&&a.uuid===uuid&&a.documentName==="Actor"&&!a.isToken&&!a.pack?a:null;};
const sameRequest=(a,b)=>!!a&&!!b&&["version","requesterId","characterUuid","companionUuid","group","sceneId","levelId"].every(k=>a[k]===b[k]);
const requestData=m=>m?.getFlag?.(SYS,REQUEST_FLAG)??m?.flags?.[SYS]?.[REQUEST_FLAG];
const realAuthor=m=>m?.author?.id??(typeof m?.author==="string"?m.author:null)??m?.user?.id??m?._source?.author??m?._source?.user;
/** Revalidate a request against its actual author and current existing actor links.
 * Used every time the GM clicks and again during explicit native placement. */
export function validateCompanionRequest(message,env=defaults(),{status="pending"}={}){
  const r=requestData(message),author=realAuthor(message),requester=env.game?.users?.get?.(author);
  if(!r||r.version!==1||r.status!==status||!requester||requester.id!==r.requesterId||!isCompanionGroup(r.group))return null;
  const actor=worldActor(r.characterUuid,env);
  if(actor?.type!=="character"||!actorOwner(actor,requester))return null;
  if(!validGroup({actor},r.group))return null;
  const source=linkedTarget({actor},r.group,r.companionUuid,env,requester);
  if(!source||source.id===actor.id)return null;
  if(!env.game?.scenes?.get?.(r.sceneId))return null;
  return {r,actor,source,requester};
}
/** A player may explicitly request GM assistance. Nothing executes on another
 * user's behalf: GMs receive a private chat message and decide whether to place. */
export async function requestCompanionPlacement(sheet,group,uuid,env=defaults()){
  if(!validGroup(sheet,group))return warn(env,"This companion section is disabled or its required class level has not been reached.");
  const user=env.game?.user,source=linkedTarget(sheet,group,uuid,env);
  if(!actorOwner(sheet.actor,user)||!sheet.isEditable||!source)return warn(env,"Only the character's owner may request placement of a visible linked actor.");
  if(!worldActor(sheet.actor.uuid,env))return warn(env,"Open the character's world Actor sheet before requesting GM placement.");
  if(!env.canvas?.ready||!env.canvas.scene)return warn(env,"Open the intended scene before requesting placement.");
  const gms=Array.from(env.game?.users?.values?.()??env.game?.users??[]).filter(u=>u.isGM).map(u=>u.id);
  if(!gms.length)return warn(env,"No GM is available for token placement.");
  if(!env.Chat?.create)return warn(env,"Chat is unavailable for a GM placement request.");
  const r={version:1,requesterId:user.id,characterUuid:sheet.actor.uuid,companionUuid:uuid,group,sceneId:env.canvas.scene.id,levelId:env.canvas.level?.id??null,status:"pending"};
  const content='<div class="sw-companion-request"><b>Companion placement request</b><p>'+escape(sheet.actor.name)+' requests '+escape(source.name)+' in '+escape(env.canvas.scene.name)+'.</p><p>GM: review the request and choose the token location. Class rules, costs and ownership remain manual.</p></div>';
  const msg=await env.Chat.create({speaker:env.Chat.getSpeaker?.({actor:sheet.actor}),content,whisper:gms,flags:{[SYS]:{[REQUEST_FLAG]:r}}});
  if(!msg)return warn(env,"Couldn't send the GM placement request.");
  env.notify?.info?.("Placement request sent privately to the GM.");
  return {ok:true,requestId:msg.id};
}
const activeGM=env=>!!env.game?.user?.isGM&&env.game?.users?.activeGM?.id===env.game.user.id;
/** This button is executed by the active GM only, not by a privileged socket. */
export async function fulfillCompanionRequest(message,env=defaults()){
  if(!activeGM(env))return warn(env,"Only the active GM can fulfill a companion placement request.");
  const valid=validateCompanionRequest(message,env);
  if(!valid)return warn(env,"This companion request is no longer valid.");
  const {r,actor}=valid;
  if(env.canvas?.scene?.id!==r.sceneId||(env.canvas?.level?.id??null)!==r.levelId)return warn(env,"View the requested scene and level manually, then click Place.");
  if(placementBusy||requestLocks.has(message.id))return warn(env,"Finish or cancel the current placement first.");
  requestLocks.add(message.id);
  let result;
  try{
    // Lock before await, then mark status so stale cards cannot replay.
    await message.setFlag(SYS,REQUEST_FLAG,{...r,status:"placing"});
    result=await summonCompanion({actor,isEditable:true},r.group,r.companionUuid,env,{
      validateRequest:()=>activeGM(env)&&sameRequest(r,validateCompanionRequest(message,env,{status:"placing"})?.r)
    });
  }finally{
    const status=result?.placed===1?"placed":"pending";
    try{
      if(requestData(message)?.status==="placing"&&sameRequest(r,requestData(message)))await message.setFlag(SYS,REQUEST_FLAG,{...r,status});
    }finally{requestLocks.delete(message.id);}
  }
  return result;
}
/** Render only for the GM. Unprivileged users cannot see a placement control. */
export function renderCompanionRequest(message,html,env=defaults()){
  const root=html?.[0]??html,r=requestData(message);
  if(!r||!env.game?.user?.isGM||!root?.querySelector)return;
  const host=root.querySelector(".sw-companion-request");if(!host||host.querySelector("[data-companion-gm]"))return;
  const doc=root.ownerDocument;
  const status=element(doc,"small","sw-companion-status",r.status==="placed"?"Placed":r.status==="placing"?"Placement in progress":"Awaiting GM");
  status.dataset.companionGm="status";host.append(status);
  if(r.status==="pending"){
    const b=action(doc,"Place companion",()=>fulfillCompanionRequest(message,env),{disabled:!activeGM(env),title:"Open explicit native placement preview"});
    b.dataset.companionGm="place";host.append(b);
  }
}
export function registerCompanionRequests(){globalThis.Hooks?.on?.("renderChatMessageHTML",(message,html)=>renderCompanionRequest(message,html));}
/** Strip hidden HTML and do not copy secrets/notes into the character sheet. */
export function publicLoreText(html,doc=globalThis.document){
  if(!doc?.createElement)return "";
  const fragment=doc.createElement("template");fragment.innerHTML=String(html??"");
  fragment.content.querySelectorAll("script,style,template,iframe,object,embed,.secret,.gm-only,[data-secret],[data-gm-only],[data-visibility=\"gm\"],[hidden]").forEach(e=>e.remove());
  return (fragment.content.textContent??"").replace(/\s+/g," ").trim();
}
const element=(doc,tag,cls,text)=>{
  const el=doc.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;
};
function action(doc,label,fn,{title="",disabled=false}={}){
  const b=element(doc,"button","sw-companion-btn",label);b.type="button";b.title=title;b.disabled=disabled;
  b.addEventListener("click",async ev=>{ev.preventDefault();ev.stopPropagation();if(b.disabled)return;b.disabled=true;try{await fn();}catch(err){console.warn("sw25 | companion action failed",err);globalThis.ui?.notifications?.warn("Companion action failed.");}finally{b.disabled=disabled;}});
  return b;
}
function card(doc,sheet,link,env,edit,available=true){
  const row=element(doc,"div","sw-companion-row");
  const target=resolveCompanion(link.uuid,env.game?.actors,env.game?.user,env.game?.users);
  const preview=target?companionPreview(target,env.game?.user,{plainText:h=>publicLoreText(h,doc)}):null;
  if(preview){
    const img=element(doc,"img","sw-companion-img");img.alt="";if(preview.img)img.src=preview.img;
    row.append(img);
    const details=element(doc,"div","sw-companion-detail");
    details.append(element(doc,"b","sw-companion-name",preview.name));
    if(preview.stats.length)details.append(element(doc,"small","sw-companion-stats",preview.stats.map(st=>st.label+" "+st.value).join(" · ")));
    else details.append(element(doc,"small","sw-companion-stats",preview.type+(preview.full?"":" · Details on actor sheet")));
    const more=element(doc,"details","sw-companion-more");more.append(element(doc,"summary",null,"Preview"));
    if(preview.parts.length){
      const parts=element(doc,"div","sw-companion-parts");
      for(const p of preview.parts)parts.append(element(doc,"div",null,[p.name,"HP "+p.hp,"MP "+p.mp,p.accuracy==null?"":"Acc "+p.accuracy,p.evasion==null?"":"Eva "+p.evasion,p.defense==null?"":"DEF "+p.defense].filter(Boolean).join(" · ")));
      more.append(parts);
    }
    if(preview.lore)more.append(element(doc,"p","sw-companion-lore",preview.lore+(preview.lore.length===600?"…":"")));
    if(!preview.parts.length&&!preview.lore)more.append(element(doc,"p","hint","Open the actor sheet to view its details."));
    details.append(more);row.append(details);
    const buttons=element(doc,"div","sw-companion-actions");
    buttons.append(action(doc,"Open",()=>openCompanion(sheet,link.group,link.uuid,env),{title:"Open the existing actor sheet"}));
    if(available&&actorOwner(sheet.actor,env.game?.user)&&sheet.isEditable){
      const allowed=actorOwner(target,env.game?.user)&&env.config?.Token?.documentClass?.canUserCreate?.(env.game?.user)===true;
      if(allowed)buttons.append(action(doc,"Summon",()=>summonCompanion(sheet,link.group,link.uuid,env),{title:"Choose the token's location on the viewed scene"}));
      if(!allowed||!env.game?.user?.isGM)buttons.append(action(doc,"Request GM",()=>requestCompanionPlacement(sheet,link.group,link.uuid,env),{title:"Send a private placement request; the GM chooses whether and where to place the token"}));
    }
    if(edit)buttons.append(action(doc,"Unlink",()=>unlinkCompanion(sheet,link.group,link.uuid,env),{title:"Remove only this reference; the actor and its placed tokens are not deleted"}));
    row.append(buttons);
  }else{
    row.classList.add("unavailable");
    row.append(element(doc,"span","sw-companion-detail","Linked actor unavailable (missing or restricted)"));
    if(edit)row.append(action(doc,"Unlink",()=>unlinkCompanion(sheet,link.group,link.uuid,env),{title:"Remove this broken reference only"}));
  }
  return row;
}
/** In both layouts the section is in an unconditional Magic tab host, with class
 * groups derived from owned classes. Play mode keeps Open/Summon, Edit adds drop/remove. */
export function renderCompanionSection(sheet,html,env=defaults()){
  const root=html?.[0]??html,actor=sheet.actor;
  if(actor?.type!=="character"||actor.system?.toFellow||!root?.querySelector)return;
  const host=root.querySelector(".sw-companion-host")??root.querySelector(".sw-compact-techniques")??root.querySelector('.tab[data-tab="classes"]');
  if(!host)return;
  // Never mount in a collapsible spell list or moving technique row.
  host.querySelector(".sw-companions")?.remove();
  const edit=manageAllowed(sheet,env),groups=companionGroups(actor.items,companionLinks(actor),{editing:edit});
  if(!groups.length)return;
  const doc=root.ownerDocument,section=element(doc,"section","panel sw-companions");
  const heading=element(doc,"h3","sw-companion-heading","Companions & summons");
  section.append(heading);
  section.append(element(doc,"p","hint","Links to player-owned world NPCs and monsters. Use the normal class rules, costs and GM approval; Summon only places a token."));
  for(const gr of groups){
    const g=element(doc,"section","sw-companion-group");
    g.dataset.swCompanionGroup=gr.id;
    g.append(element(doc,"h4",null,gr.title+" · "+gr.purpose));
    if(!gr.canLink)g.append(element(doc,"small","hint",gr.reason));
    for(const link of gr.links)g.append(card(doc,sheet,link,env,edit,gr.canLink));
    if(edit&&gr.canLink){
      const drop=element(doc,"div","sw-companion-drop","+ Drop a player-owned world NPC or monster here");
      drop.dataset.swCompanionDrop=gr.id;drop.title="Link to this existing actor (does not duplicate, grant or summon)";
      drop.addEventListener("dragover",ev=>{ev.preventDefault();drop.classList.add("over");});
      drop.addEventListener("dragleave",()=>drop.classList.remove("over"));
      const picker=element(doc,"details","sw-companion-picker");
      picker.append(element(doc,"summary",null,"+ Select a world actor"));
      const search=element(doc,"input","sw-companion-search");
      search.type="search";search.placeholder="Search owned NPCs and monsters…";search.setAttribute("aria-label","Search eligible companions");
      const results=element(doc,"div","sw-companion-results");
      const list=()=>{
        results.replaceChildren();
        const query=search.value.trim().toLocaleLowerCase();
        const selected=new Set(companionLinks(actor).filter(l=>l.group===gr.id).map(l=>l.uuid));
        const matches=companionCandidates(env.game?.actors,env.game?.user,env.game?.users)
          .filter(a=>!selected.has(a.uuid)&&(!query||String(a.name).toLocaleLowerCase().includes(query)));
        for(const a of matches){
          const b=action(doc,a.name,()=>linkCompanion(sheet,gr.id,a.uuid,env),{title:"Link this existing "+a.type});
          const img=element(doc,"img",null);img.alt="";if(a.img)img.src=a.img;b.prepend(img);
          b.append(element(doc,"small",null,a.type==="npc"?"NPC":"Monster"));results.append(b);
        }
        if(!matches.length)results.append(element(doc,"p","hint","No unlinked eligible world actors. Ask the GM to assign normal Owner permission."));
      };
      picker.addEventListener("toggle",()=>{if(picker.open)list();});
      search.addEventListener("input",ev=>{ev.stopPropagation();list();});
      search.addEventListener("change",ev=>ev.stopPropagation());
      search.addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();ev.stopPropagation();}});
      picker.append(search,results);g.append(picker,drop);
    }else if(gr.canLink&&!gr.links.length)g.append(element(doc,"p","hint","No actors linked. Enter Edit mode to link one."));
    section.append(g);
  }
  const toggle=host.querySelector(":scope > .showtoggle");
  if(toggle)toggle.before(section);else host.append(section);
  // A stable shortcut by each relevant class keeps the links findable even
  // if the sheet restores a scroll position below the top panel.
  for(const anchor of root.querySelectorAll("[data-sw-companion-jump-group]")){
    const group=anchor.dataset.swCompanionJumpGroup;
    anchor.querySelector(".sw-companion-jump")?.remove();
    if(!groups.some(g=>g.id===group))continue;
    const jump=action(doc,"Companions",async()=>{
      const target=section.querySelector('[data-sw-companion-group="'+group+'"]');
      if(target)target.scrollIntoView?.({block:"nearest",behavior:"instant"});
    },{title:"Jump to this class's linked companions and summons"});
    jump.classList.add("sw-companion-jump");anchor.append(jump);
  }
}
