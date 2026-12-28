/** Creature Checks are a GM-entered flag model, never PC abilities or classes. */
import { postStatblockResult } from "../rules/sb-result.mjs";
const FLAG="sw25-ce";
import { buildCreatureChecks, normalizeCreatureChecks, CREATURE_CHECK_FLAG, CREATURE_GROUPS } from "../rules/creature-checks.mjs";
export function creatureSkillCheckModel(actor) {
  return buildCreatureChecks(actor.flags?.[FLAG]?.[CREATURE_CHECK_FLAG],{npc:actor.type==="npc",editable:!!actor.isOwner});
}
const canCreatureCheck=actor=>["monster","npc"].includes(actor?.type)&&actor.isOwner;
export async function rollCreatureCheck(actor,id,{fixed=false}={}){
  if(!canCreatureCheck(actor))return null;
  const row=creatureSkillCheckModel(actor).rows.find(r=>r.id===id);
  if(!row)return null;
  return postStatblockResult(actor,{label:row.label,formula:row.formula,fixed:row.fixed,mode:fixed?"fixed":"roll"});
}
/** Write only the actor's own check flags. All control input is validated and normalized. */
export async function changeCreatureCheck(actor,{group,id,field,value}={}){
  if(!canCreatureCheck(actor)) return false;
  const data=normalizeCreatureChecks(actor.flags?.[FLAG]?.[CREATURE_CHECK_FLAG]);
  if(group&&field==="bonus"&&CREATURE_GROUPS.includes(group))data.groups[group]=value;
  else if(field==="add"){
    const label=String(value??"").trim().slice(0,80);if(!label)return false;
    const suffix=globalThis.foundry?.utils?.randomID?.(12)?.toLowerCase()??Math.random().toString(36).slice(2);
    data.custom.push({id:"custom-"+suffix,label,group:"other"});
  }else if(field==="remove"){
    if(!data.custom.some(c=>c.id===id))return false;
    data.custom=data.custom.filter(c=>c.id!==id);delete data.rows[id];
  }else if(["label","group","purpose","timing","restrictions"].includes(field)){
    const c=data.custom.find(c=>c.id===id);if(!c)return false;
    if(field==="label"&&!String(value??"").trim())return false;
    if(field==="group"&&!CREATURE_GROUPS.includes(value))return false;
    c[field]=value;
  }else if(["applies","mod"].includes(field)){
    if(!buildCreatureChecks(data).rows.some(r=>r.id===id))return false;
    data.rows[id]={...data.rows[id],[field]:value};
  }else return false;
  await actor.setFlag(FLAG,CREATURE_CHECK_FLAG,normalizeCreatureChecks(data));
  return true;
}
export function bindCreatureSkillChecks(sheet,html){
  const root=html?.[0]??html,host=root?.querySelector?.(".sw-creature-checks");if(!host)return;
  const actor=sheet.actor,state=sheet._creatureCheckFilters??={query:"",group:"all",open:new Set()};
  const search=host.querySelector("[data-creature-search]");if(search)search.value=state.query;
  function filter(){
    const query=state.query.toLowerCase().trim();
    for(const g of host.querySelectorAll("[data-creature-group]")){
      let count=0;for(const r of g.querySelectorAll("[data-creature-row]")){
        const matches=!query||r.textContent.toLowerCase().includes(query);r.hidden=!matches;if(matches)count++;
      }
      g.hidden=(state.group!=="all"&&state.group!==g.dataset.creatureGroup)||!count;
    }
    host.querySelectorAll("[data-creature-filter]").forEach(b=>{b.classList.toggle("active",state.group===b.dataset.creatureFilter);b.setAttribute("aria-pressed",String(state.group===b.dataset.creatureFilter));});
  }
  search?.addEventListener("input",()=>{state.query=search.value;filter();});
  host.querySelectorAll("[data-creature-filter]").forEach(b=>b.addEventListener("click",ev=>{ev.preventDefault();state.group=b.dataset.creatureFilter;filter();}));
  host.querySelectorAll("details[data-creature-detail]").forEach(d=>{const key=d.dataset.creatureDetail;d.open=state.open.has(key);d.addEventListener("toggle",()=>d.open?state.open.add(key):state.open.delete(key));});
  host.querySelectorAll("input,select,textarea").forEach(el=>el.addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();ev.stopPropagation();}}));
  host.querySelectorAll("[data-creature-change]").forEach(el=>el.addEventListener("change",async ev=>{
    ev.stopPropagation();if(!sheet.isEditable||!canCreatureCheck(actor))return;
    const {id,group,creatureChange:field}=el.dataset;
    if(["label","group","purpose","timing","restrictions"].includes(field)&&!sheet._sbEdit)return;
    await changeCreatureCheck(actor,{id,group,field,value:el.type==="checkbox"?el.checked:el.value});
  }));
  host.querySelectorAll("[data-creature-roll]").forEach(b=>b.addEventListener("click",async ev=>{
    ev.preventDefault();ev.stopPropagation();if(!sheet.isEditable||!canCreatureCheck(actor)||b.disabled)return;
    b.disabled=true;try{await rollCreatureCheck(actor,b.dataset.creatureRoll,{fixed:b.dataset.fixed==="1"});}finally{b.disabled=false;}
  }));
  host.querySelectorAll("[data-creature-add],[data-creature-remove]").forEach(b=>b.addEventListener("click",async ev=>{
    ev.preventDefault();ev.stopPropagation();if(!sheet.isEditable||!sheet._sbEdit||!canCreatureCheck(actor)||b.disabled)return;b.disabled=true;
    try{const input=host.querySelector("[data-creature-new]");await changeCreatureCheck(actor,{id:b.dataset.creatureRemove,field:b.hasAttribute("data-creature-add")?"add":"remove",value:input?.value});}finally{b.disabled=false;}
  }));
  filter();
}
