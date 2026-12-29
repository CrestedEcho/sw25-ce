/** Readable technique rows reuse the actual native buttons, resource banner and
 * item documents. No alternative rolling or resource-spending paths. */
import { itemTiming, readableResistance } from "./sheet-feedback.mjs";
import { techniqueSummary } from "./compact-model.mjs";
const clean=x=>String(x??"").trim().replace(/\s+/g," ");
const fact=x=>{const s=clean(x);return s&&s!=="-"&&s!=="—"&&s!=="0"?s:"";};
const count=(s,k)=>Number(s[k])||0;
const rhythm=(s,suffix)=>[["up","Uplifting"],["down","Calming"],["charm","Enchanting"]].map(([k,label])=>count(s,k+suffix)?`${count(s,k+suffix)} ${label}`:"").filter(Boolean).join(" · ");
export function techniqueRowView(item) {
  const s=item?.system??{}, type=item?.type;
  let cost="", extra=[];
  if(type==="magicalsong"){
    cost=s.type==="final"?(rhythm(s,"cost")?"Spend "+rhythm(s,"cost"):"No Rhythm cost configured"):(rhythm(s,"get")?"Gain "+rhythm(s,"get"):"—");
    if(s.type==="song"&&rhythm(s,"add"))extra.push(`Flourish ${fact(s.singpoint)||"—"}: +${rhythm(s,"add")}`);
    if(fact(s.propname))extra.push(s.propname);
  } else if(type==="alchemytech"){
    cost=["red","green","black","white","gold"].map(k=>count(s,k)?`${count(s,k)} ${k} card(s)`:"").filter(Boolean).join("; ");
    extra.push(s.rangeshape,s.target);
  } else if(type==="tactics"){
    cost=[count(s,"get")?"Gain "+s.get+" Edge":"",count(s,"cost")?"Spend "+s.cost+" Edge":""].filter(Boolean).join(" · ");
    extra.push(s.linename,s.rank?"Rank "+s.rank:"",s.cond);
  } else if(type==="phasearea"){
    cost=[s.typename,"Qi",s.mincost,s.maxcost&&s.maxcost!==s.mincost?"– "+s.maxcost:""].filter(Boolean).join(" ");
    extra.push(s.time,s.propname);
  } else if(type==="ridingtrick")extra.push(s.support,s.rtpart);
  else if(type==="infusion")extra.push(s.itpart,s.humanoid);
  else {
    cost=[fact(s.mpcost)?s.mpcost+" MP":"",fact(s.hpcost)?s.hpcost+" HP"+(fact(s.maxhpcost)?" (max "+s.maxhpcost+")":""):""].filter(Boolean).join(" · ");
    extra.push(s.time,s.target,s.rangeshape,s.rank?"Rank "+s.rank:"",s.resistbase);
  }
  if(!cost)cost=type==="enhancearts"?techniqueSummary(item):"—";
  const timing=itemTiming(item);
  return {cost,timing:timing.label,timingTip:timing.tip,checkHint:timing.checkHint,resist:readableResistance(item),extra:extra.map(fact).filter(Boolean).join(" · ")||"—"};
}
const cell=(className,label,text,title)=>{
  const d=document.createElement("div");d.className="sw-tech-cell "+className;d.textContent=text;d.dataset.label=label;if(title){d.title=title;d.dataset.tooltip=title;}return d;
};
/** Move existing live controls (not cloned) so their original handlers survive.
 * Resource items, sheet edit paths and inline descriptions stay intact. */
export function arrangeTechniqueRow(li,item,actor,canEdit) {
  if(li.classList.contains("sw-tech-table-row"))return;
  const row=li.querySelector(":scope > .flexrow"),name=row?.querySelector(".item-name");
  if(!row||!name)return;
  const ol=li.closest(".items-list");
  li.classList.add("sw-tech-table-row");row.classList.add("sw-tech-row-grid");
  if(ol&&!ol.classList.contains("sw-tech-table")){
    ol.classList.add("sw-tech-table");
    // Only replace the *techniques* table header. The other header belongs to resource Items.
    const head=[...ol.children].find(x=>x.classList.contains("items-header")&&x.querySelector(".item-create"));
    if(head){
      head.className="items-header sw-tech-table-head";
      const create=head.querySelector(".item-create");
      head.replaceChildren(...["Ability","Cost / Rhythm","Timing","Resistance","Details","Actions"].map(t=>cell("","",t)));
      if(canEdit&&create){head.classList.add("sw-tech-table-editable");head.lastElementChild.append(create);}
    }
  }
  const r=techniqueRowView(item);
  const buttons=[...name.querySelectorAll(".sw-tech-reference,.sw-tech-post,.sw-tech-expand")];
  const controls=row.querySelector(".item-controls");
  const actionCell=document.createElement("div");actionCell.className="sw-tech-inline-actions";
  // Post → Use → Expand, consistent with the spell row. Keep original listeners.
  for(const sel of [".sw-tech-reference",".sw-tech-post",".sw-tech-expand"]){const b=buttons.find(b=>b.matches(sel));if(b){if(!actor.isOwner&&!b.matches(".sw-tech-expand"))b.disabled=true;actionCell.append(b);}}
  if(controls){
    if(!canEdit)for(const b of controls.querySelectorAll(".item-edit,.item-delete"))b.hidden=true;
    actionCell.append(controls);
  }
  // Pins may already have been mounted by the compact decorator before the
  // native table is arranged. Keep them in Actions, even without edit controls.
  for(const pin of row.querySelectorAll(".sw-cp-pin"))actionCell.append(pin);
  // A legacy image click used to execute the item bypassing the technique flow.
  // Make the icon purely visual. Keep the named Use and Post buttons authoritative.
  const image=name.querySelector(".item-image .rollable");
  if(image){
    const holder=document.createElement("span");holder.append(...image.childNodes);image.replaceWith(holder);
  }
  name.querySelectorAll(".sw25-action-mark,.sw-cp-tech-info").forEach(e=>e.remove());
  // The old columns are duplicated by the explicit view above; retain additional
  // native values in the expanded description for customized items.
  const desc=li.querySelector(".item-description");
  if(desc) {
    const oldFacts=[...row.querySelectorAll(":scope > .item-prop")].map(e=>clean(e.textContent)).filter(x=>x&&x!=="-"&&x!=="—");
    if(oldFacts.length){const extra=document.createElement("p");extra.className="sw-tech-legacy-facts";extra.textContent="Additional item data: "+oldFacts.join(" · ");desc.prepend(extra);}
  }
  const timingCell=cell("sw-tech-timing","Timing",r.timing,r.timingTip);
  if(r.checkHint){const hint=document.createElement("small");hint.className="sw-timing-hint";hint.textContent=r.checkHint;timingCell.append(hint);}
  row.replaceChildren(name,cell("sw-tech-cost","Cost / Rhythm",r.cost,r.cost),timingCell,cell("sw-tech-resist","Resistance",r.resist),cell("sw-tech-extra","Details",r.extra,r.extra),actionCell);
}
