import { techniqueSummary, TECHNIQUE_KINDS } from "./compact-model.mjs";

function pinButton(doc,key,pinned) {
  const button=doc.createElement("button");
  button.type="button";button.className="sw-cp-pin"+(pinned?" pinned":"");button.dataset.favKey=key;button.dataset.favOp="toggle";
  button.textContent=pinned?"★":"☆";button.title=pinned?"Remove from favorites":"Pin to favorites";button.setAttribute("aria-label",button.title);button.setAttribute("aria-pressed",String(pinned));return button;
}
/** Mount favorite controls inside existing row actions. Legacy spells gain a
 * reference-only Post; Fairy spells already have one native Post control. */
export function decorateCompactRows(sheet,root) {
  const doc=root.ownerDocument??root;
  const pins=new Set(sheet._compactModel?.pins??[]),known=new Set(sheet._compactModel?.rows.map(r=>r.key)??[]);
  for(const row of root.querySelectorAll(".sw-cp-main li.item[data-item-id], .sw-cp-main .ce7-row[data-item-id], .sw-cp-main .ce7-feat-slot[data-item-id], .sw-cp-main .sw-ledger-row[data-item-id]")){
    const key="item:"+row.dataset.itemId;
    if(!known.has(key)||row.querySelector(".sw-cp-pin")||row.closest(".sw-cp-action-list"))continue;
    const end=row.querySelector(".sw-fairy-spell-actions, .sw25-sr-actions, .sw-tech-inline-actions, .sw25-wc-btns, .sw-ledger-actions")
      ??row.querySelector(".item-controls")??row.querySelector(".item-name")??row;
    end.append(pinButton(doc,key,pins.has(key)));
    const item=sheet.actor.items.get(row.dataset.itemId);
    if(item?.type==="spell"&&!row.querySelector(".sw-cp-spell-post, .sw-fairy-spell-actions > button.sw25-spell-name")){
      const button=doc.createElement("button");button.type="button";button.className="sw-cp-spell-post";
      button.dataset.compactRun=key;button.textContent="Post";button.title="Post spell description; no MP spent";
      end.prepend(button);
    }
    // Technique hook adds its own native Post and expand controls. Display the costs as
    // inert informational text (hide the old resource-spending controls as before).
    if(TECHNIQUE_KINDS.has(item?.type)&&!row.classList?.contains("sw-tech-table-row")&&!row.querySelector(".sw-cp-tech-info")){
      const name=row.querySelector(".item-name");
      if(name){const el=doc.createElement("small");el.className="sw-cp-tech-info";el.textContent=techniqueSummary(item);name.append(el);}
    }
  }
  for(const row of root.querySelectorAll(".sw-cp-main .skc-row[data-check]")){
    const key="check:"+row.dataset.check;
    if(!known.has(key)||row.querySelector(".sw-cp-pin"))continue;
    const end=row.querySelector(".skc-rolls")??row;end.append(pinButton(doc,key,pins.has(key)));
  }
}
