/** Shared Power Table reference for sheets and chat. Standalone lookup, roll and
 * post never alter a character, an attack card, item use, or XP. */
import { powerLookup, powerRollRow } from "./power-lookup.mjs";
import { currentRollMode, rollMessageData, rollModeFields } from "./dice-fx.mjs";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const validRate = v => (typeof v==="number"||typeof v==="string"&&/^\d+$/.test(v.trim())) && Number.isInteger(Number(v)) && Number(v)>=0 && Number(v)<=100;
const validRow = row => Array.isArray(row) && row.length===10 && row.every(v=>(typeof v==="number"||typeof v==="string"&&v.trim()!=="")&&Number.isFinite(Number(v)));
const sourceName = s=>({item:"Item-specific table",journal:"World Reference Power Table",bundled:"",mixed:"Item + reference cells",reference:"Reference Power Table"})[s]??"Reference Power Table";
export function powerButtonHTML(power, {row=null,source=null,highlight=null,label=null}={}) {
  if (!validRate(power)) return "";
  const rate=Number(power);
  return `<button type="button" class="sw25-power-lookup" data-sw25-power="${rate}"${validRow(row)?` data-sw25-row="${esc(JSON.stringify(row.map(Number)))}"`:""}${source?` data-sw25-source="${esc(source)}"`:""}${highlight!=null?` data-sw25-highlight="${Number(highlight)||2}"`:""} title="View Power Table" aria-label="View Power ${rate} table">${esc(label??`Power ${rate}`)}</button>`;
}
/** Explicit raw roll for a posted reference/item. Not a damage/apply action. */
export function powerRollButtonHTML(power,{row=null,source=null,label=null}={}) {
  const button=powerButtonHTML(power,{row,source,label:label??`Roll Power ${Number(power)}`});
  return button.replace('class="sw25-power-lookup"','class="sw25-power-lookup sw25-power-direct" data-sw25-direct-roll="true"')
    .replace('title="View Power Table"','title="Roll the raw Power Table value (no automatic item effects)"')
    .replace('aria-label="View Power ','aria-label="Roll raw Power ');
}
/** A source explicitly calls for a table but has no trusted numeric rate. */
export function powerSearchButtonHTML(label="Open Power Table") {
  return `<button type="button" class="sw25-power-lookup" data-sw25-search="true" title="Find a Power Table, then roll or post it">${esc(label)}</button>`;
}
export function referenceRow(power,journal={}) {
  const cells=Array.from({length:10},(_,i)=>powerLookup(power,i+3,{journal}));
  return {power:Number(power),row:cells.map(c=>c.value),source:cells[0].source};
}
export function powerRowHTML(power,row,source,highlight=null) {
  if(!validRate(power)||!validRow(row))return "";
  const columns=[2,...Array.from({length:10},(_,i)=>i+3)];
  const highlightCell=t=>Number(highlight)===t?' class="sw25-power-highlight" aria-current="true" style="background:#e3bd58;color:#17130c;font-weight:bold"':'';
  const sourceLabel=sourceName(source);
  return `<p><strong>Power ${Number(power)}</strong>${sourceLabel?` · ${esc(sourceLabel)}`:""}</p><table class="sw25-power-grid" style="width:100%;text-align:center"><thead><tr><th>2d6</th>${columns.map(t=>`<th${highlightCell(t)}>${t}</th>`).join("")}</tr></thead><tbody><tr><th>Value</th><td${highlightCell(2)} title="Initial double one: fumble (0 damage, +50 XP)">—</td>${row.map((v,i)=>`<td${highlightCell(i+3)}>${esc(v)}</td>`).join("")}</tr></tbody></table><small>First natural 2 = fumble (0 damage, +50 XP). A critical reroll of 2 ends the chain and keeps prior damage.</small>`;
}
export function weaponPowerButton(pt,journal={}) {
  if(!Array.isArray(pt)||!validRate(pt[0]))return "";
  const r=powerRollRow(pt,{journal});
  return powerButtonHTML(r.power,{row:r.row,source:r.source});
}
export function spellPowerButton(power,pt,journal={}) {
  const rate=power?.rate??power;
  if(!validRate(rate))return "";
  if(validRow(power?.table))return powerButtonHTML(rate,{row:power.table,source:"item"});
  // Numeric spells with an explicit legacy table match the legacy roller.
  if(Array.isArray(pt)&&validRate(pt[0]))return weaponPowerButton(pt,journal);
  const r=referenceRow(rate,journal);return powerButtonHTML(r.power,{row:r.row,source:r.source});
}
/** Raw table lookup: intentionally no critical threshold or actor modifiers. */
export function referenceRollResult(ref, total) {
  if (!validRate(ref?.power) || !validRow(ref.row) || !Number.isInteger(total) || total < 2 || total > 12) throw new RangeError("Invalid Power Table roll.");
  return {power:Number(ref.power),row:ref.row.map(Number),source:ref.source,total,value:total===2?0:Number(ref.row[total-3]),fumble:total===2};
}

/** Private source cards stay private even when the user's current mode is public.
 * The source visibility is authoritative; self-roll can further narrow a visible card.
 * A new lookup from a sheet uses the current core roll mode. */
export function referenceAudience(message, mode=currentRollMode(), user=globalThis.game?.user, users=globalThis.game?.users??[]) {
  const sourceWhisper=Array.from(message?.whisper??[]).map(u=>u?.id??u).filter(Boolean);
  const gmIds=Array.from(users).filter(u=>u.isGM).map(u=>u.id);
  if (sourceWhisper.length || message?.blind) {
    if (mode==="selfroll" && (!message.blind || user?.isGM)) return {whisper:[user?.id].filter(Boolean),blind:false};
    // Never add new third-party readers to a private source message. A more
    // restrictive selected roll mode may narrow its recipients further.
    const audience=sourceWhisper.length?sourceWhisper:gmIds.length?gmIds:[user?.id].filter(Boolean);
    if(mode==="blindroll"){
      const allowed=audience.filter(id=>gmIds.includes(id));
      if(user?.isGM&&user.id&&!allowed.includes(user.id))allowed.push(user.id);
      if(!allowed.length)throw new Error("No authorized GM recipient for this blind reference roll.");
      return {whisper:allowed,blind:true};
    }
    if(mode==="gmroll"&&!message.blind)return {whisper:[...new Set([user?.id,...audience.filter(id=>gmIds.includes(id))].filter(Boolean))],blind:false};
    return {whisper:audience,blind:!!message.blind};
  }
  return rollModeFields(mode,{selfId:user?.id,gmIds});
}

const rawNote="Raw Power Table value only; no bonuses, critical chain, resource costs, XP award or automatic damage.";
const controls=ref=>`<div class="sw25-power-tools"><button type="button" data-sw25-power-action="roll"><i class="fas fa-dice" aria-hidden="true"></i> Roll Power ${Number(ref.power)}</button><button type="button" data-sw25-power-action="post"><i class="fas fa-comment" aria-hidden="true"></i> Post Table</button></div>`;
const statusHTML=message=>`<div class="sw25-power-result" role="status" aria-live="polite">${message??""}</div>`;
export function referencePanelHTML(ref,highlight=null,status="") {
  return powerRowHTML(ref.power,ref.row,ref.source,highlight)+controls(ref)+statusHTML(status);
}
function resultHTML(result) {
  return result.fumble
    ? `<strong>2d6 = 2 · double one — table value 0</strong> <small>No XP awarded by this reference roll.</small>`
    : `<strong>2d6 = ${result.total} · table value ${esc(result.value)}</strong>`;
}
function referenceLink(ref,highlight=null) {
  return powerButtonHTML(ref.power,{row:ref.row,source:ref.source,highlight,label:`Power ${ref.power} table`});
}

/** Real Foundry roll message, honoring source/current visibility and Dice So Nice.
 * No damage flags, no Apply actions, and no automatic critical reroll. */
export async function postReferencePowerRoll(ref,{sourceMessage=null,speaker=null,mode=currentRollMode(),RollClass=globalThis.Roll,chat=globalThis.ChatMessage}={}) {
  // Validate before rolling (especially a stale or malformed clicked button).
  if(!validRate(ref?.power)||!validRow(ref.row))throw new RangeError("Invalid Power Table row.");
  const visibility=referenceAudience(sourceMessage,mode);
  const roll=await new RollClass("2d6").evaluate();
  const result=referenceRollResult(ref,Number(roll.total));
  const content=`<div class="sw25-power-post"><p><b>Power ${result.power} · reference roll</b> ${referenceLink(ref,result.total)}</p><p>${resultHTML(result)}</p><small>${esc(rawNote)}</small></div>`;
  const data=rollMessageData({speaker:speaker??chat.getSpeaker(),content,rolls:[roll]},{mode});
  Object.assign(data,visibility);
  await chat.create(data);
  return {result,blind:visibility.blind};
}

export async function postReferencePowerTable(ref,{sourceMessage=null,speaker=null,mode=currentRollMode(),chat=globalThis.ChatMessage}={}) {
  if(!validRate(ref?.power)||!validRow(ref.row))throw new RangeError("Invalid Power Table row.");
  return chat.create({speaker:speaker??chat.getSpeaker(),content:`<div class="sw25-power-post">${powerRowHTML(ref.power,ref.row,ref.source)}<p>${referenceLink(ref)} ${powerRollButtonHTML(ref.power,{row:ref.row,source:ref.source})}</p></div>`,...referenceAudience(sourceMessage,mode)});
}

/** Mount once per DialogV2. The opened chat-card row remains pinned even if its
 * item-specific cells differ from the world catalogue. Search edits only the
 * separate reference row. Both rows can be posted or rolled directly. */
export function mountReferenceDialog(root,{current=null,highlight=null,journal={},initialPower=0,sourceMessage=null,speaker=null,roll=postReferencePowerRoll,post=postReferencePowerTable}={}) {
  const input=root.querySelector("input[name=powerSearch]");
  const searchBox=root.querySelector(".sw25-power-search-result");
  const currentBox=root.querySelector(".sw25-power-current");
  let searched=null,busy=false;
  const refresh=()=>{
    if(!input||!searchBox)return;
    if(!validRate(input.value)){searched=null;searchBox.textContent="Enter a Power from 0 to 100.";return;}
    searched=referenceRow(input.value,journal);
    searchBox.innerHTML=referencePanelHTML(searched);
  };
  if(current&&currentBox)currentBox.innerHTML=referencePanelHTML(current,highlight);
  if(input)input.value=String(initialPower);
  if(!current)refresh();
  else if(searchBox)searchBox.innerHTML="<small>Change the rating to look up a separate reference row.</small>";
  input?.addEventListener("input",refresh);
  root.addEventListener("click",async ev=>{
    const b=ev.target?.closest?.("[data-sw25-power-action]");
    if(!b||!root.contains(b))return;
    ev.preventDefault();ev.stopPropagation();
    if(busy)return;
    const panel=b.closest(".sw25-power-current,.sw25-power-search-result");
    const ref=panel===currentBox?current:panel===searchBox?searched:null;
    if(!ref)return;
    const action=b.dataset.sw25PowerAction;
    if(!["post","roll"].includes(action))return;
    busy=true;if(input)input.disabled=true;
    const disable=flag=>root.querySelectorAll("[data-sw25-power-action]").forEach(x=>x.disabled=flag);
    disable(true);
    try{
      const options={sourceMessage,speaker};
      if(action==="post"){
        await post(ref,options);
        const status=panel.querySelector(".sw25-power-result");if(status)status.textContent="Table posted to chat.";
      }else{
        const {result,blind}=await roll(ref,options);
        if(blind&&!globalThis.game?.user?.isGM){
          const status=panel.querySelector(".sw25-power-result");if(status)status.textContent="Blind roll posted to GM.";
        }else panel.innerHTML=referencePanelHTML(ref,result.total,resultHTML(result));
      }
    }catch(e){
      console.error("sw25 | Power Table action",e);
      const status=panel.querySelector(".sw25-power-result");if(status)status.textContent="Could not post to chat. Try again.";
      globalThis.ui?.notifications?.warn?.("Could not post the Power Table result.");
    }finally{busy=false;if(input)input.disabled=false;disable(false);}
  });
}

export async function openPowerTableDialog({journal=globalThis.game?.sw25?.referencePowerTable??{},current=null,highlight=null,initialPower=current?.power??0,sourceMessage=null,actor=null}={}) {
  const rate=validRate(initialPower)?Number(initialPower):0;
  const content=`<div class="sw25-power-reference">${current?`<div class="sw25-power-panel sw25-power-current"></div><hr>`:""}<label class="sw25-power-search-label">Find any reference Power: <input type="number" min="0" max="100" step="1" name="powerSearch" value="${rate}"></label><div class="sw25-power-panel sw25-power-search-result" aria-live="polite"></div><p class="sw25-power-help"><small>${esc(rawNote)}</small></p><details><summary>All reference Power rates (0–100)</summary><div style="max-height:250px;overflow:auto"><table style="width:100%;text-align:center"><thead><tr><th>Power</th><th>2</th>${Array.from({length:10},(_,i)=>`<th>${i+3}</th>`).join("")}</tr></thead><tbody>${Array.from({length:101},(_,i)=>`<tr><th>${i}</th><td>—</td>${referenceRow(i,journal).row.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details></div>`;
  const speaker=actor?globalThis.ChatMessage?.getSpeaker?.({actor}):null;
  return foundry.applications.api.DialogV2.wait({window:{title:"Power Table"},position:{width:560},content,render:(_e,dlg)=>mountReferenceDialog(dlg.element,{current,highlight,journal,initialPower:rate,sourceMessage,speaker}),buttons:[{action:"close",label:"Close",default:true}],rejectClose:false});
}

export function registerPowerTableUI(journal={}) {
  const safe=s=>new Handlebars.SafeString(s);
  Handlebars.registerHelper("sw25WeaponPowerButton",pt=>safe(weaponPowerButton(pt,journal)));
  Handlebars.registerHelper("sw25SpellPowerButton",(power,pt)=>safe(spellPowerButton(power,pt,journal)));
  Handlebars.registerHelper("sw25RolledPowerButtons",(power,rolls)=>safe(Array.isArray(rolls)&&rolls.length
    ? rolls.map(r=>powerButtonHTML(r.power,{row:r.row,source:r.source,highlight:r.total})).join(" ")
    : powerButtonHTML(power)));
  // Capture before delegated .powerrollable click handlers so opening a row never rolls damage.
  document.addEventListener("click", async ev=>{
    const b=ev.target?.closest?.(".sw25-power-lookup");
    if(!b)return;
    ev.preventDefault();ev.stopPropagation();
    const messageId=b.closest("[data-message-id]")?.dataset.messageId;
    const sourceMessage=messageId?globalThis.game?.messages?.get?.(messageId):null;
    if(b.dataset.sw25Search==="true")return openPowerTableDialog({journal,sourceMessage});
    const rate=b.dataset.sw25Power;
    if(!validRate(rate))return;
    let row=null;try{row=JSON.parse(b.dataset.sw25Row??"null");}catch{}
    const current=validRow(row)?{power:Number(rate),row:row.map(Number),source:b.dataset.sw25Source}:referenceRow(rate,journal);
    if(b.dataset.sw25DirectRoll==="true"){
      if(b.disabled)return;
      b.disabled=true;
      try{await postReferencePowerRoll(current,{sourceMessage});}
      catch(e){console.error("sw25 | reference roll",e);globalThis.ui?.notifications?.warn?.("Could not post the Power Table roll.");}
      finally{b.disabled=false;}
      return;
    }
    await openPowerTableDialog({journal,current,highlight:b.dataset.sw25Highlight,sourceMessage});
  },true);
}
