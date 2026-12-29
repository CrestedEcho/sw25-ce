// Fairy contract and gem rules, Magus Arts pp. 135–137 (original summaries).
// A typed spell uses rank rather than class level. A valid daily selection is
// separate from the equipment check; legacy equipment never implies a gem color.
import { spellTypeOf, spellLevelOf } from "./spell-school.mjs";
const SYS="sw25-ce";
export const ELEMENTS=Object.freeze([
  {key:"earth",name:"Earth",examples:"Topaz, chrysoberyl, amber",color:"#b48b37"},
  {key:"water",name:"Water / Ice",examples:"Sapphire, aquamarine, blue opal",color:"#427fae"},
  {key:"fire",name:"Fire",examples:"Ruby, garnet, fire opal",color:"#b74840"},
  {key:"wind",name:"Wind",examples:"Emerald, jadeite, peridot",color:"#588553"},
  {key:"light",name:"Light",examples:"Diamond, zircon, moonstone",color:"#b5a184"},
  {key:"dark",name:"Dark",examples:"Black agate, opal, mixed-color gems",color:"#775b95"},
]);
const KEYS=ELEMENTS.map(e=>e.key);
export const GEM_TIERS=Object.freeze([2,4,6,8,10,12,14,15].map((max,i)=>({max,min:i===7?15:max-1,price:50*(i+1),label:`Lv. ${i===7?15:`${max-1}–${max}`} · ${50*(i+1)}G`})));
const FOCUSED=[0,0,0,4,5,6,8,9,10,12,13,14,15,15,15,15];
const ALL_TYPED=[0,0,0,2,3,4,4,5,6,6,7,8,8,9,10,10];
const ALL_SPECIAL=[0,0,0,1,1,1,2,2,2,3,3,3,4,4,4,5];
const n0=v=>Math.max(0,Math.floor(Number(v)||0));
const norm=s=>String(s??"").toLowerCase().replace(/[^a-z0-9]/g,"");
const named=(x)=>x?.id??x?._id??"";
const ownItems=actor=>[...(actor?.items??[])];
const dataOf=x=>x?.flags?.[SYS]?.data??x?.flags?.["sw25-ce-test"]?.data??{};
const flagsOf=x=>x?.flags?.[SYS]??x?.flags?.["sw25-ce-test"]??{};
const qty=x=>x?.system?.quantity==null||x.system.quantity===""?1:n0(x.system.quantity);
export function fairyTamerLevel(actor){
  const chosen=actor?.system?.frskillUsed||actor?.system?.frskill;
  const skills=ownItems(actor).filter(x=>x.type==="skill");
  const it=(chosen&&skills.find(x=>x.name===chosen))||skills.find(x=>["fairytamer","fairy"].includes(norm(flagsOf(x).slug||dataOf(x).slug||x.name)));
  return Math.min(15,n0(it?.system?.skilllevel));
}
export function selectedElements(source){
  return KEYS.filter(k=>Array.isArray(source)?source.includes(k):source?.[k]===true);
}
export function fairyLimits(lv,count){
  const level=Math.min(15,n0(lv));count=Number(count);
  const valid=level>=1&&(count===4||((count===3||count===6)&&level>=3));
  const typed=!valid?0:count===3?FOCUSED[level]:count===6?ALL_TYPED[level]:level;
  return {level,count,valid,basic:level,typed,special:valid&&count===6?ALL_SPECIAL[level]:0,
    label:valid?(count===6?`${typed} / ${ALL_SPECIAL[level]}`:String(typed)):"—",
    note:!level?"Fairy Tamer level is not set.":!valid?(level<3?"Choose exactly four systems. Three or six requires Fairy Tamer level 3.":"Choose exactly three, four, or six systems."):count===3&&level===15?"At level 15 the chart marks three systems as having no advantage; four gives the same maximum rank.":""};
}
export function gemTier(level){return GEM_TIERS.find(t=>t.max>=Math.max(1,n0(level)))??GEM_TIERS.at(-1);}
export function fairyState(actor){
  const f=actor?.getFlag?.(SYS,"fairyContract")??flagsOf(actor).fairyContract??{};
  const active=selectedElements(actor?.system?.attributes?.fairy??{});
  const pattern=[3,4,6].includes(Number(f.draftPattern))?Number(f.draftPattern):([3,4,6].includes(active.length)?active.length:4);
  const draft=Array.isArray(f.draftElements)?selectedElements(f.draftElements):active.slice();
  return {...f,draftPattern:pattern,draftElements:draft,gems:{...(f.gems??{})}};
}
export function pickPattern(state,count,level){
  if(!fairyLimits(level,count).valid)return null;
  return {...state,draftPattern:Number(count),draftElements:Number(count)===6?KEYS.slice():selectedElements(state.draftElements).slice(0,Number(count))};
}
export function toggleDraftElement(state,element){
  if(!KEYS.includes(element)||state.draftPattern===6)return null;
  const old=selectedElements(state.draftElements);
  if(old.includes(element))return {...state,draftElements:old.filter(k=>k!==element)};
  if(old.length>=state.draftPattern)return null;
  return {...state,draftElements:selectedElements([...old,element])};
}
export function renewFairyContract(state,level,{worldTime=null}={}){
  const elements=selectedElements(state.draftElements);
  if(elements.length!==state.draftPattern||!fairyLimits(level,elements.length).valid)return null;
  return {attributes:Object.fromEntries(KEYS.map(k=>[k,elements.includes(k)])),
    state:{...state,draftElements:elements,renewed:true,lastWorldTime:worldTime}};
}
function gemKind(item){
  const v=dataOf(item).fairyGem??flagsOf(item).fairyGem;
  if(v?.kind)return v;
  const s=norm(flagsOf(item).slug||dataOf(item).iconSlug||item.name);
  if(s==="fairytamersgem")return {kind:"gem",generic:true};
  if(s==="gemcase")return {kind:"case",capacity:4,minLevel:1};
  if(s==="ornatejewelry"||s==="ornatejewellery")return {kind:"jewelry",capacity:6,minLevel:3};
  return null;
}
export function fairyInventory(actor){
  const holders=[{id:"standalone",name:"Individual accessory (manual)",capacity:6,minLevel:1,manual:true,available:true}];
  let gemCount=0,generic=0;const specific=[];
  for(const item of ownItems(actor)){
    const m=gemKind(item);if(!m)continue;
    const q=Math.min(99,qty(item));if(!q)continue;
    if(m.kind==="gem"){
      gemCount+=q;
      const tier=GEM_TIERS.find(t=>t.max===Number(m.tierMax));
      if(!tier&&!m.element)generic+=q;
      else specific.push({id:named(item),q,tier:tier?.max??0,element:KEYS.includes(m.element)?m.element:null,manual:!tier});
      continue;
    }
    if(!["case","jewelry"].includes(m.kind))continue;
    // Legacy holder records are Item (not accessory), and their equip flag is
    // not reliable. Explicit equipped accessory records *are* authoritative.
    const native=item.type==="accessory";
    for(let i=0;i<Math.min(q,6);i++)holders.push({id:`${named(item)}:${i+1}`,name:`${item.name}${q>1?` #${i+1}`:""}`,
      capacity:m.kind==="case"?4:6,minLevel:m.kind==="jewelry"?3:1,manual:!native,available:!native||item.system?.equip===true});
  }
  return {gemCount,generic,specific,holders};
}
/** Match actual owned gem quantities to each declared tier/element. Generic
 * base documents do not encode color or tier, so only explicit player
 * attestation may assign them. Explicit typed/tier metadata cannot be raised
 * by attestation. Small 6-element matching, no double counting. */
function matchGems(requests,inv){
  const units=[...inv.specific.flatMap(g=>Array.from({length:Math.min(6,g.q)},()=>g)),...Array.from({length:Math.min(6,inv.generic)},()=>({tier:0,element:null,manual:true}))];
  const ordered=[...requests].sort((a,b)=>b.tier-a.tier);
  const fits=(r,u)=>(!u.element||u.element===r.key)&&(u.tier===0||u.tier>=r.tier);
  function solve(i,used){
    if(i===ordered.length)return true;
    return units.some((u,j)=>!used.has(j)&&fits(ordered[i],u)&&solve(i+1,new Set([...used,j])));
  }
  return solve(0,new Set());
}
export function fairyEquipment(actor,state=fairyState(actor),selection=selectedElements(actor?.system?.attributes?.fairy)){
  const level=fairyTamerLevel(actor),required=gemTier(level),inv=fairyInventory(actor),sel=selectedElements(selection);
  const requests=sel.map(key=>({key,tier:n0(state.gems?.[key]?.tier),holder:state.gems?.[key]?.holder,confirmed:state.gems?.[key]?.confirmed===true}));
  const fitted=requests.filter(r=>r.tier&&r.holder&&r.confirmed);
  const counts=Object.fromEntries(inv.holders.map(h=>[h.id,fitted.filter(r=>r.holder===h.id).length]));
  const enough=matchGems(fitted,inv);
  const elements=Object.fromEntries(ELEMENTS.map(e=>{
    const r=state.gems?.[e.key]??{},tier=GEM_TIERS.find(t=>t.max===Number(r.tier)),holder=inv.holders.find(h=>h.id===r.holder);
    let reason="";
    if(!tier)reason="Gem grade not specified";
    else if(tier.max<required.max)reason=`Gem tier too low (needs ${required.label})`;
    else if(!holder)reason="Gem accessory / case not assigned";
    else if(holder.minLevel>level)reason="Ornate Jewelry requires Fairy Tamer level 3";
    else if(!holder.available)reason="Accessory is not equipped";
    else if(!r.confirmed)reason="Equipment not confirmed";
    else if(sel.includes(e.key)&&counts[holder.id]>holder.capacity)reason=`Holder capacity exceeded (${holder.capacity} gems)`;
    else if(sel.includes(e.key)&&!enough)reason="Owned gem quantities / grades do not cover the declared loadout";
    else if(!sel.includes(e.key)&&!matchGems([{key:e.key,tier:tier.max}],inv))reason="No matching owned gem for this assignment";
    return [e.key,{...e,tier:tier?.max??0,tierLabel:tier?.label??"Unspecified",holder:holder?.id??"",holderLabel:holder?.name??"No holder",
      ready:!reason,confirmed:r.confirmed===true,reason,manual:!reason,selected:sel.includes(e.key)}];
  }));
  const missing=sel.map(k=>elements[k]).filter(x=>!x.ready);
  return {required,inv,elements,missing,ready:sel.length-missing.length,total:sel.length};
}
function fairyProp(v){
  const n=norm(v).replace(/^fairy/,"");
  return ["water","ice","waterice"].includes(n)?"water":KEYS.includes(n)?n:null;
}
export function fairySpellKind(item){
  if(spellTypeOf(item)!=="fairy")return null;
  const s=item.system??{},f=dataOf(item),kind=norm(s.fairytype||f.fairyType||f.fairytype),element=fairyProp(s.fairyprop||f.fairyProp||f.fairyElement||f.element);
  const type=["basefairy","basicfairy","basic","base"].includes(kind)?"basic":["specialfairy","special"].includes(kind)?"special":["propfairy","typed","elemental","prop"].includes(kind)||element?"typed":"unknown";
  return {type,element,level:spellLevelOf(item,0)};
}
export function fairyEligibility(actor,item){
  const sp=fairySpellKind(item);if(!sp)return {applicable:false,ok:true,reasons:[]};
  const level=fairyTamerLevel(actor),active=selectedElements(actor?.system?.attributes?.fairy),limits=fairyLimits(level,active.length);
  const state=fairyState(actor),equip=fairyEquipment(actor,state,active),reasons=[];
  if(!limits.valid)reasons.push(limits.note);
  if(!sp.level)reasons.push("Spell rank / level not specified");
  const element=ELEMENTS.find(e=>e.key===sp.element);
  let required="All selected Fairy Tamer’s Gems",label="Basic",cap=limits.basic;
  if(sp.type==="typed"){
    label=element?.name??"Unknown element";required=element?`Requires ${element.name} Fairy Tamer’s Gem`:"Spell element not specified";
    cap=limits.typed;
    if(!element)reasons.push(required);else if(!active.includes(element.key))reasons.push(`No ${element.name} contract`);
  }else if(sp.type==="special"){
    label="Special";required="Requires all six contracted and equipped Fairy Tamer’s Gems";cap=limits.special;
    if(active.length!==6)reasons.push("Requires six-element contract");
  }else if(sp.type==="unknown"){label="Review";required="Fairy magic type not specified";reasons.push(required);}
  if(sp.level>cap&&limits.valid)reasons.push(`${sp.type==="basic"?"Level":"Rank"} ${sp.level} exceeds limit ${cap}`);
  if(limits.valid&&equip.missing.length)reasons.push(equip.missing.map(e=>`${e.name}: ${e.reason}`).join("; "));
  return {applicable:true,ok:reasons.length===0,label,required,cap,spellRank:sp.level,element:sp.element,
    color:element?.color??"#775b95",reasons,status:reasons.length?(reasons[0].length>55?"Review gems / contract":reasons[0]):"Ready (verified loadout)",
    tooltip:[required,...reasons,...(sp.type==="typed"&&sp.level>equip.required.max?["Focused spell rank exceeds the class-level-priced gem tier; verify your GM’s interpretation."]:[])].join(" · "),limits,equipment:equip,
    // The book prices gems by Level; typed ranks are a separate chart.
    reviewHigherRank:sp.type==="typed"&&sp.level>equip.required.max};
}
export function fairyContractModel(actor,{worldTime=null}={}){
  const level=fairyTamerLevel(actor),state=fairyState(actor),active=selectedElements(actor?.system?.attributes?.fairy),limits=fairyLimits(level,active.length);
  const draft=selectedElements(state.draftElements),eq=fairyEquipment(actor,state,active),draftEq=fairyEquipment(actor,state,draft);
  const editable=actor?.isOwner!==false;
  // Clock information is only advisory; manual renewal remains possible even
  // when the table does not advance Foundry's world time.
  const day=t=>Math.floor((Number(t)-21600)/86400);
  const renewalDue=state.renewed&&state.lastWorldTime!=null&&worldTime!=null&&Number.isFinite(Number(worldTime))&&Number.isFinite(Number(state.lastWorldTime))&&day(worldTime)>day(state.lastWorldTime);
  const renewNote=renewalDue?"World clock crossed sunrise since renewal; confirm the new daily contract manually.":state.renewed?"Renewed manually. Confirm next sunrise with your GM.":"Existing selection not yet renewed in the tracker.";
  const options=[3,4,6].map(count=>({...fairyLimits(level,count),selected:state.draftPattern===count,active:active.length===count&&limits.valid,
      title:`${count} elements`,caption:{3:"Focused contract",4:"Standard contract",6:"All systems contract"}[count],disabled:!fairyLimits(level,count).valid,
      rankText:fairyLimits(level,count).valid?`Rank ${fairyLimits(level,count).typed}${count===6?` + Special ${fairyLimits(level,count).special}`:""}`:"Unavailable"}));
  return {level,limits,state,editable,options,pattern:state.draftPattern,draftCount:draft.length,activeCount:active.length,
    activeLabel:limits.valid?`${active.length} elements · Rank ${limits.typed}${limits.special?` + Special ${limits.special}`:""}`:"Invalid or no active contract",
    dirty:draft.join(",")!==active.join(",")||state.draftPattern!==active.length,canRenew:editable&&draft.length===state.draftPattern&&fairyLimits(level,draft.length).valid,
    inventory: eq.inv,ready: eq.ready,total:eq.total,draftReady:draftEq.ready,gemTier:eq.required,
    note:limits.note,renewNote,renewalDue,
    elements:ELEMENTS.map(e=>({...draftEq.elements[e.key],active:active.includes(e.key),draft:draft.includes(e.key),disabled:!editable||state.draftPattern===6,
      gemOptions:GEM_TIERS.map(t=>({...t,selected:t.max===draftEq.elements[e.key].tier})),
      holderOptions:eq.inv.holders.map(h=>({...h,selected:draftEq.elements[e.key].holder===h.id,
        disabled:!h.available||h.minLevel>level})),
    }))};
}
