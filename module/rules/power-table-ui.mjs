/** One read-only Power Table reference for sheets and chat. No roll, resource or actor mutation. */
import { powerLookup, powerRollRow } from "./power-lookup.mjs";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const validRate = v => v !== null && v !== undefined && v !== "" && Number.isInteger(Number(v)) && Number(v)>=0 && Number(v)<=100;
const validRow = row => Array.isArray(row) && row.length===10 && row.every(v=>v!==null && v!==""&&Number.isFinite(Number(v)));
const sourceName = s=>({item:"Item-specific table",journal:"World Reference Power Table",bundled:"Unofficial community table",mixed:"Item + reference cells",reference:"Reference Power Table"})[s]??"Reference Power Table";
export function powerButtonHTML(power, {row=null,source=null,highlight=null,label=null}={}) {
  if (!validRate(power)) return "";
  const rate=Number(power);
  return `<button type="button" class="sw25-power-lookup" data-sw25-power="${rate}"${validRow(row)?` data-sw25-row="${esc(JSON.stringify(row.map(Number)))}"`:""}${source?` data-sw25-source="${esc(source)}"`:""}${highlight!=null?` data-sw25-highlight="${Number(highlight)||2}"`:""} title="View Power Table" aria-label="View Power ${rate} table">${esc(label??`K${rate}`)}</button>`;
}
export function referenceRow(power,journal={}) {
  const cells=Array.from({length:10},(_,i)=>powerLookup(power,i+3,{journal}));
  return {power:Number(power),row:cells.map(c=>c.value),source:cells[0].source};
}
export function powerRowHTML(power,row,source,highlight=null) {
  if(!validRate(power)||!validRow(row))return "";
  const columns=[2,...Array.from({length:10},(_,i)=>i+3)];
  const highlightCell=t=>Number(highlight)===t?' class="sw25-power-highlight" aria-current="true" style="background:#e3bd58;color:#17130c;font-weight:bold"':'';
  return `<p><strong>Power ${Number(power)}</strong> · ${esc(sourceName(source))}</p><table style="width:100%;text-align:center"><thead><tr><th>2d6</th>${columns.map(t=>`<th${highlightCell(t)}>${t}</th>`).join("")}</tr></thead><tbody><tr><th>Value</th><td${highlightCell(2)} title="Initial double one: fumble (0 damage, +50 XP)">—</td>${row.map((v,i)=>`<td${highlightCell(i+3)}>${esc(v)}</td>`).join("")}</tr></tbody></table><small>First natural 2 = fumble (0 damage, +50 XP). A critical reroll of 2 ends the chain and keeps prior damage.</small>`;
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
export function registerPowerTableUI(journal={}) {
  const safe=s=>new Handlebars.SafeString(s);
  Handlebars.registerHelper("sw25WeaponPowerButton",pt=>safe(weaponPowerButton(pt,journal)));
  Handlebars.registerHelper("sw25SpellPowerButton",(power,pt)=>safe(spellPowerButton(power,pt,journal)));
  Handlebars.registerHelper("sw25RolledPowerButtons",(power,rolls)=>safe(Array.isArray(rolls)&&rolls.length
    ? rolls.map(r=>powerButtonHTML(r.power,{row:r.row,source:r.source,highlight:r.total})).join(" ")
    : powerButtonHTML(power)));
  // Capture before delegated .powerrollable click handlers so the reference never rolls damage.
  document.addEventListener("click", async ev=>{
    const b=ev.target?.closest?.(".sw25-power-lookup");
    if(!b)return;
    ev.preventDefault();ev.stopPropagation();
    const rate=Number(b.dataset.sw25Power);
    if(!validRate(rate))return;
    let row=null;try{row=JSON.parse(b.dataset.sw25Row??"null");}catch{}
    const current=validRow(row)?{power:rate,row,source:b.dataset.sw25Source}:referenceRow(rate,journal);
    const highlight=b.dataset.sw25Highlight;
    const content=`<div class="sw25-power-reference"><div class="sw25-power-current">${powerRowHTML(current.power,current.row,current.source,highlight)}</div><hr><label>Find any Power rating: <input type="number" min="0" max="100" step="1" name="powerSearch" value="${rate}"></label><div class="sw25-power-search-result" aria-live="polite"></div><details><summary>All reference Power rates (0–100)</summary><div style="max-height:250px;overflow:auto"><table style="width:100%;text-align:center"><thead><tr><th>Power</th><th>2</th>${Array.from({length:10},(_,i)=>`<th>${i+3}</th>`).join("")}</tr></thead><tbody>${Array.from({length:101},(_,i)=>`<tr><th>${i}</th><td>—</td>${referenceRow(i,journal).row.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details></div>`;
    await foundry.applications.api.DialogV2.wait({window:{title:"Power Table"},position:{width:560},content,render:(_e,dlg)=>{
      const root=dlg.element;
      const input=root.querySelector("input[name=powerSearch]");
      const box=root.querySelector(".sw25-power-search-result");
      input?.addEventListener("input",()=>{
        const v=input.value;
        if(!validRate(v)){box.textContent="Enter a Power from 0 to 100.";return;}
        const ref=referenceRow(v,journal);box.innerHTML=powerRowHTML(ref.power,ref.row,ref.source);
      });
    },buttons:[{action:"close",label:"Close",default:true}],rejectClose:false});
  },true);
}
