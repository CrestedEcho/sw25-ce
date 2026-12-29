/** Priest's current faith and earned progression. The embedded class item stays
 * authoritative; journal metadata supplies presentation, never additional spells. */
import {grantList, choicePick, planGrants} from "../rules/engine.mjs";
import {deityPackIds, lookupDeity} from "../rules/god-resolver.mjs";
import {promptChoice, syncGrants} from "../rules/grants.mjs";

const SYS="sw25-ce";
const title=s=>String(s??"").replace(/[-_]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
const flag=(item,key)=>item?.getFlag?.(SYS,key)??item?.flags?.[SYS]?.[key];
const idOf=i=>i?.id??i?._id;
const lv=i=>Number(i?.system?.skilllevel)||0;
const optId=o=>String(typeof o==="object"&&o?o.id??o.ref??o.slug:o);
const allowedChoice=(g,id,level)=>!!g&&!!id&&(!g.options.length||g.options.some(o=>optId(o)===id))&&!(Number(g.optionsMinLevel?.[id])>level);
const classIsPriest=i=>i?.type==="skill"&&(String(flag(i,"slug")??i.name).trim().toLowerCase()==="priest"||grantList(i.system?.autoFeats).some(g=>g.choose==="god"));
export function priestClass(actor) {
  return [...(actor?.items??[])].filter(i=>classIsPriest(i)&&lv(i)>0).sort((a,b)=>lv(b)-lv(a))[0]??null;
}

/** Resolve only from the active channel, and only from accessible journal packs.
 * Noncanonical/custom journal references can be displayed if an explicit class
 * choice already points there; they never acquire an assumed canonical rank. */
export async function priestJournal(slug,{game=globalThis.game}={}) {
  if(!slug)return null;
  const key=String(slug).trim().toLowerCase();
  const systemId=game?.system?.id??SYS;
  for(const id of deityPackIds(systemId)){
    const pack=game?.packs?.get?.(id);
    if(!pack||pack.documentName!=="JournalEntry"||pack.visible===false)continue;
    try{
      const idx=await pack.getIndex({fields:[`flags.${systemId}.slug`]});
      const matches=[...(idx?.contents??idx??[])].filter(e=>String(e.flags?.[systemId]?.slug??"").toLowerCase()===key);
      if(matches.length>1)return null;
      if(!matches.length)continue;
      const journal=await pack.getDocument(matches[0]._id??matches[0].id);
      if(!journal||journal.visible===false||journal.testUserPermission?.(game.user,"LIMITED")===false)return null;
      const f=journal.flags?.[systemId]??{},data=f.data??{};
      const rank=lookupDeity(key,{systemId,indexes:[[journal]]})?.rank??null;
      return {journal,name:journal.name,rank,portrait:f.thumbnail||data.thumbnail||f.portrait||data.portrait||null,
        title:data.title||data.domain||"",holySymbol:data.holySymbol||"",specialSpells:Array.isArray(data.specialSpells)?data.specialSpells:[]};
    }catch(e){console.warn("sw25 | deity journal unavailable",id,e);}
  }
  return null;
}

export function priestDeityModel(actor,cls=priestClass(actor),record=null){
  if(!cls)return null;
  const level=lv(cls),raw=cls.system?.autoFeats??[],grants=grantList(raw);
  const choices=flag(cls,"choices")??{},choice=grants.find(g=>g.choose==="god"&&g.level<=level)??null;
  const selected=choice?choicePick(choice,choices):choices.god??null;
  const selection=selected==null?null:String(selected);
  const allowed=allowedChoice(choice,selection,level);
  const plan=planGrants(raw,level,choices,[],flag(cls,"grantOverrides")??{});
  const wanted=new Set(plan.want.filter(g=>g.kind==="spell").map(g=>g.ref));
  const spells=[...(actor.items??[])].filter(i=>i.type==="spell");
  const has=ref=>spells.find(i=>flag(i,"slug")===ref||(flag(i,"autoFrom")?.class===idOf(cls)&&flag(i,"autoFrom")?.ref===ref));
  const special=selection?grants.filter(g=>g.kind==="spell"&&[].concat(g.when?.god??[]).map(String).includes(selection)): [];
  const specials=[...new Map(special.map(g=>[g.ref,g])).values()].sort((a,b)=>a.level-b.level||a.ref.localeCompare(b.ref));
  const rows=specials.map(g=>{
    const owned=has(g.ref),eligible=wanted.has(g.ref),metadata=record?.specialSpells?.find(s=>s.ref===g.ref);
    return {ref:g.ref,level:g.level,name:owned?.name||metadata?.name||title(g.ref.split("/").at(-1)),
      status:level<g.level?"Upcoming":!eligible?"Not granted":owned?"Known":"Missing",owned:!!owned,eligible};
  });
  const basic=grants.filter(g=>g.kind==="spell"&&!g.when?.god&&wanted.has(g.ref));
  const earned=rows.filter(r=>r.eligible),missing=earned.filter(r=>r.status==="Missing").length;
  return {cls,choice,level,selection,allowed,record,name:record?.name||title(selection),rows,
    known:earned.filter(r=>r.owned).length,earned:earned.length,missing,basicKnown:basic.filter(g=>has(g.ref)).length,basicTotal:basic.length};
}

const canEdit=(sheet,actor)=>actor?.isOwner===true&&sheet?.isEditable!==false;
function node(doc,tag,cls,txt){
  const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;
}
function button(doc,text,action){
  const b=node(doc,"button","sw-priest-button",text);b.type="button";b.dataset.priestAction=action;return b;
}
function section(doc,model,{editable=false,editMode=false}={}){
  const m=model,rec=m.record,card=node(doc,"section","sw-priest-deity");
  card.setAttribute("aria-label","Priest deity");
  const head=node(doc,"div","sw-priest-banner");
  const portrait=node(doc,"img","sw-priest-portrait");
  const fallback="systems/sw25-ce/assets/icons/divination.svg";
  portrait.alt=rec?.portrait?`${m.name} portrait`:"";portrait.src=rec?.portrait||fallback;
  portrait.addEventListener("error",()=>{portrait.src=fallback;portrait.alt="";},{once:true});
  const titles=node(doc,"div","sw-priest-titles");
  titles.append(node(doc,"span","sw-priest-eyebrow",`${m.cls.name} · Lv. ${m.level} · Divine Magic`),
    node(doc,"h3","sw-priest-name",m.selection?m.name:"Choose a deity"));
  if(rec?.title)titles.append(node(doc,"span","sw-priest-subtitle",rec.title));
  head.append(portrait,titles);
  const actions=node(doc,"div","sw-priest-actions");
  if(rec?.journal)actions.append(button(doc,"Open deity journal","journal"));
  if(editable&&m.choice&&(!m.selection||editMode))actions.append(button(doc,m.selection?"Change deity":"Choose deity","choose"));
  if(editable&&editMode&&m.selection&&(m.missing||m.basicKnown<m.basicTotal))actions.append(button(doc,"Sync learned spells","sync"));
  if(actions.childElementCount)head.append(actions);
  card.append(head);
  const body=node(doc,"div","sw-priest-body");
  if(m.selection){
    const meta=node(doc,"div","sw-priest-meta");
    const badge=node(doc,"span","sw-priest-rank",rec?.rank?`${title(rec.rank)} deity`:"Rank not verified");
    meta.append(badge,node(doc,"span","sw-priest-count",`Basic spells ${m.basicKnown}/${m.basicTotal}`),node(doc,"span","sw-priest-count",`Specialized ${m.known}/${m.earned} earned`));
    body.append(meta);
    if(rec?.holySymbol){const symbol=node(doc,"div","sw-priest-symbol");symbol.append(node(doc,"b","","Holy Symbol · equip to cast"),node(doc,"span","",rec.holySymbol));body.append(symbol);}
    else body.append(node(doc,"p","sw-priest-note","Holy Symbol: consult the deity entry; equip the symbol before casting."));
    if(!rec)body.append(node(doc,"p","sw-priest-note","Deity journal unavailable. The class's grant rules still determine spell access."));
    if(!m.allowed)body.append(node(doc,"p","sw-priest-note","This faith is not in the embedded class's current choices. Review the class configuration."));
    if(m.rows.length){
      const progression=node(doc,"div","sw-priest-progression");
      progression.append(node(doc,"h4","","Specialized Divine Magic"));
      const list=node(doc,"ul","sw-priest-spells");
      for(const row of m.rows){
        const li=node(doc,"li","sw-priest-spell");
        li.append(node(doc,"span","sw-priest-lvl",`Lv. ${row.level}`),node(doc,"span","sw-priest-spellname",row.name),node(doc,"span",`sw-priest-state sw-priest-${row.status.toLowerCase().replaceAll(" ","-")}`,row.status));
        list.append(li);
      }
      progression.append(list);body.append(progression);
    }else body.append(node(doc,"p","sw-priest-note","No deity-specific progression is configured on this class."));
    if(m.missing)body.append(node(doc,"p","sw-priest-note sw-priest-warning",`${m.missing} earned specialized spell(s) missing from this actor. Check the compendium and class grants.`));
  }else{
    body.append(node(doc,"p","sw-priest-note","Basic Divine Magic is shared. Choose one deity to unlock its specialized spells at the required Priest levels."));
    if(!m.choice)body.append(node(doc,"p","sw-priest-note","No deity choice is configured on this class item."));
  }
  card.append(body);return card;
}

/** The same choice dialog and grant engine used by normal class-level changes.
 * Never grant spells solely from the journal or mutate a non-owner's actor. */
export async function selectPriestDeity(sheet,cls,{prompt=promptChoice,sync=syncGrants,confirm=globalThis.foundry?.applications?.api?.DialogV2?.confirm?.bind(globalThis.foundry.applications.api.DialogV2)}={}){
  const actor=sheet.actor,now=priestClass(actor);
  if(!canEdit(sheet,actor)||!now||idOf(now)!==idOf(cls))return false;
  const model=priestDeityModel(actor,now);
  if(!model.choice||model.selection&&!actor.system?.isEdit)return false;
  const original=model.selection;
  const pick=await prompt(now,model.choice);
  if(!pick||pick===original||!allowedChoice(model.choice,pick,model.level))return false;
  if(original){
    if(!confirm||!await confirm({window:{title:"Change deity?"},content:"<p>Changing faith replaces the previous deity's automatically granted spells with the new deity's earned spells. Manually added spells are retained. Confirm with your GM before changing faith.</p>"}))return false;
  }
  const current=priestClass(actor);
  if(!canEdit(sheet,actor)||idOf(current)!==idOf(now))return false;
  const fresh=priestDeityModel(actor,current);
  if(fresh.selection!==original||!fresh.choice||!allowedChoice(fresh.choice,pick,fresh.level)||original&&!actor.system?.isEdit)return false;
  // Suppress the standard update hook for this change only, then reconcile once.
  await current.update({[`flags.${SYS}.choices.${fresh.choice.key}`]:pick},{sw25Slot:true});
  await sync(actor,current,{prompt:false});
  return true;
}
export async function renderPriestDeityCard(sheet,root,{resolve=priestJournal,pick=selectPriestDeity,sync=syncGrants}={}){
  const host=root?.querySelector(".sw-priest-host");
  if(!host)return;
  const actor=sheet.actor,cls=priestClass(actor);
  if(actor?.type!=="character"||!cls){host.replaceChildren();return;}
  const initial=priestDeityModel(actor,cls);
  const rec=await resolve(initial.selection);
  if(!root.contains(host)||priestDeityModel(actor)?.selection!==initial.selection||idOf(priestClass(actor))!==idOf(cls))return;
  const model=priestDeityModel(actor,cls,rec);
  const card=section(root.ownerDocument,model,{editable:canEdit(sheet,actor),editMode:!!actor.system?.isEdit});
  host.replaceChildren(card);
  card.addEventListener("click",async event=>{
    const target=event.target.closest?.("[data-priest-action]");if(!target||target.disabled)return;
    event.preventDefault();event.stopPropagation();
    target.disabled=true;
    try{
      if(target.dataset.priestAction==="journal"){
        // Revalidate access at the moment the journal is opened.
        const current=priestDeityModel(actor);
        const verified=await resolve(current?.selection);
        if(verified?.journal?.sheet)verified.journal.sheet.render(true);
        else globalThis.ui?.notifications?.warn?.("Deity journal unavailable.");
      }else if(target.dataset.priestAction==="choose"){
        if(await pick(sheet,cls))sheet.render?.(false);
      }else if(target.dataset.priestAction==="sync"){
        const current=priestClass(actor);
        if(canEdit(sheet,actor)&&actor.system?.isEdit&&idOf(current)===idOf(cls)){await sync(actor,current,{prompt:false});sheet.render?.(false);}
      }
    }catch(e){console.warn("sw25 | priest deity card",e);globalThis.ui?.notifications?.warn?.("Could not update or open the deity. Review class grants.");}
    finally{target.disabled=false;}
  });
}
