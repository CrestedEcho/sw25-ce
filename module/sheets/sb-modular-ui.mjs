import { itemPowerReferencesHTML } from "../rules/item-power-reference.mjs";
/** Foundry adapter for stat-block compendium libraries. Owns only explicit
 * authoring updates: the source item is never updated or transferred.
 */
import { spellInfo, descCardHTML } from "../rules/spell-card.mjs";
import { spellMeta } from "../rules/sb-cast.mjs";
import { castIsWhisper } from "../rules/sb-play.mjs";
import {
  acceptsLibraryItem, abilityRows, lootArray, lootFromItem, lootRowView, editLootRow,
  lootRowsForRoll, parseLootQuantity, replaceLootItem, lootDialogPrice, embeddedCopySource, existingAbilityCopy, itemPackEntries, lootImage, lootImagePath, LOOT_FALLBACK_IMG,
} from "../rules/sb-modular.mjs";

const SYS = "sw25-ce";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
const warn = message => ui.notifications.warn(message);
const editable = sheet => !!sheet.isEditable && !!sheet._sbEdit && !!sheet.actor.isOwner;
const gmEdit = sheet => editable(sheet) && game.user.isGM;
const sourceRows = sheet => lootArray(sheet.actor._source.system?.sb?.loot);
const actorItems = actor => actor.items.contents ?? Array.from(actor.items.values?.() ?? actor.items);
const dialog = () => foundry.applications.api.DialogV2;

/** Missing module or deleted custom art must not leave a broken thumbnail.
 * No inline JavaScript is put into the document or chat message.
 */
export function bindLootImageFallback(root) {
  for (const img of root?.querySelectorAll?.("img[data-sb-loot-img]") ?? []) {
    if (img.dataset.sbLootBound) continue;
    img.dataset.sbLootBound = "1";
    const fallback = () => {
      if (img.getAttribute("src") !== LOOT_FALLBACK_IMG) img.setAttribute("src",LOOT_FALLBACK_IMG);
    };
    img.addEventListener("error",fallback);
    if (img.complete && !img.naturalWidth && img.getAttribute("src")) fallback();
  }
}
/** Legacy imported world packs often carry Compendium.world.sw-monster-loot
 * UUIDs even when installed as an external module. Resolve against the actual
 * collection only if the exact item ID survives the packaging step.
 */
export async function resolveLootItem(row, { packs = game.packs, resolve = globalThis.fromUuid } = {}) {
  if (!row?.uuid) return null;
  try { const result = await resolve(row.uuid); if (acceptsLibraryItem("loot", result)) return result; } catch { /* source missing */ }
  const m = String(row.uuid).match(/^Compendium\..*\.sw-monster-loot\.Item\.([\w-]+)$/);
  if (!m) return null;
  for (const p of itemPackEntries(packs).filter(p => (p.collection ?? p.metadata?.id ?? "").endsWith(".sw-monster-loot"))) {
    try { const result = await p.getDocument(m[1]); if (acceptsLibraryItem("loot", result)) return result; } catch { /* keep text fallback */ }
  }
  return null;
}

export async function buildModularContext(sheet, rows) {
  // Loot deliberately GM-only, even for otherwise player-owned NPCs.
  const loot = game.user.isGM ? await Promise.all((rows ?? []).map(async (r, i) => lootRowView(r, i, await resolveLootItem(r)))) : [];
  const map = sheet.actor.getFlag(SYS, "sbEmbeddedGmOnly") ?? {};
  const docs = actorItems(sheet.actor);
  const actions = await Promise.all(abilityRows(docs, map).filter(a=>game.user.isGM || !a.gmOnly).map(async a => {
    const item=sheet.actor.items.get(a.id);
    return {...a, description:await foundry.applications.ux.TextEditor.implementation.enrichHTML(item?.system?.description ?? "", {relativeTo:item,secrets:game.user.isGM&&a.gmOnly})};
  }));
  return { loot, embeddedActions: actions, canEditLoot: gmEdit(sheet), canEditLibrary: editable(sheet), showEmbedded: actions.length > 0 || editable(sheet) };
}

/** Pull only indexes, not every full Item. Search locally, resolve selected
 * row by exact pack + ID; the picker works with both module/world packs.
 */
export async function libraryIndex(kind, packs = game.packs) {
  const sources = itemPackEntries(packs);
  const settled = await Promise.allSettled(sources.map(async p => {
    const index = await p.getIndex({ fields: ["name", "type", "img"] });
    const rows = Array.from(index?.values?.() ?? index ?? []);
    return rows.filter(i => acceptsLibraryItem(kind, i)).map(i => ({
      pack: p.collection ?? p.metadata?.id, packLabel: p.metadata?.label ?? p.title ?? p.collection,
      id: i._id ?? i.id, name: i.name, type: i.type, img: i.img,
    })).filter(i => i.id && i.pack);
  }));
  return settled.flatMap(r => r.status === "fulfilled" ? r.value : []).sort((a,b) => a.name.localeCompare(b.name) || a.packLabel.localeCompare(b.packLabel));
}

export async function pickLibraryItem(kind) {
  const entries = await libraryIndex(kind);
  if (!entries.length) { warn("No accessible matching compendium items. Enable your content module, or drag an item from the sidebar."); return null; }
  const sourceOptions = [...new Map(entries.map(r => [r.pack, r.packLabel])).entries()].sort((a,b) => a[1].localeCompare(b[1]));
  const content = `<div class="sb-library-picker">
    <label>Search <input name="query" type="search" placeholder="Type a name…" autofocus></label>
    <label>Compendium <select name="pack"><option value="">All matching packs</option>${sourceOptions.map(([id,label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join("")}</select></label>
    <label>Results <select name="entry" size="12" style="width:100%; min-height:14rem"></select></label>
    <p class="sb-picker-count hint"></p>
    ${kind === "loot" ? `<div class="sb-loot-picker-preview"><img data-sb-loot-img src="${LOOT_FALLBACK_IMG}" alt=""><div><b class="sb-loot-picker-name">Choose a drop</b><small class="sb-loot-picker-source"></small></div></div>` : ""}
    <p class="hint">Copies spells and abilities onto this actor. Loot keeps a reference; adding a separate inventory copy is optional.</p>
  </div>`;
  const selected = await dialog().wait({
    window: { title: `Add ${kind === "loot" ? "loot" : kind === "spells" ? "spell" : "feat or ability"} from compendium` },
    position: { width: 540 }, content, rejectClose: false,
    buttons: [{ action: "add", label: "Choose", icon: "fas fa-plus", default: true, callback: (_e,b) => b.form.elements.entry.value },
      { action: "cancel", label: "Cancel" }],
    render: (_e,dlg) => {
      const root = dlg.element ?? _e?.target?.element;
      const query = root?.querySelector("[name=query]"), pack = root?.querySelector("[name=pack]"), select = root?.querySelector("[name=entry]");
      if (!query || !pack || !select) return;
      const preview = () => {
        if (kind !== "loot") return;
        const selected = select.value === "" ? null : entries[Number(select.value)];
        const img=root.querySelector(".sb-loot-picker-preview img");
        if (img) img.setAttribute("src",lootImage({},selected));
        const name=root.querySelector(".sb-loot-picker-name"), source=root.querySelector(".sb-loot-picker-source");
        if (name) name.textContent=selected?.name ?? "Choose a drop";
        if (source) source.textContent=selected?.packLabel ?? "";
        bindLootImageFallback(root);
      };
      const refresh = () => {
        const text = query.value.toLowerCase().trim(); const p = pack.value;
        const matching = entries.map((r,i)=>({r,i})).filter(({r}) => (!p || r.pack === p) && (!text || r.name.toLowerCase().includes(text)));
        // Cap DOM rows, not search scope; all names are searchable.
        select.innerHTML = matching.slice(0,300).map(({r,i})=>`<option value="${i}">${esc(r.name)} · ${esc(r.packLabel)}</option>`).join("");
        const count = root.querySelector(".sb-picker-count");
        if (count) count.textContent = `${matching.length} result(s)${matching.length > 300 ? " · refine search to show more" : ""}`;
        if (matching.length) select.selectedIndex=0;
        preview();
      };
      query.addEventListener("input",refresh); pack.addEventListener("change",refresh); select.addEventListener("change",preview); refresh();
    },
  }).catch(()=>null);
  if (selected == null || selected === "" || !/^\d+$/.test(String(selected))) return null;
  const row = entries[Number(selected)]; if (!row) return null;
  try { return await game.packs.get(row.pack)?.getDocument(row.id) ?? null; }
  catch { warn("The selected item could not be opened."); return null; }
}

/** Configure a row before saving it. Editing fields does not edit the linked
 * item. Blank quantity preserves older notation; no arbitrary Roll formula. */
async function lootDialog(row, title, sourceOverride=null) {
  const source = sourceOverride ?? (row.uuid ? await resolveLootItem(row) : null);
  const suggestedPrice=lootDialogPrice(row,source);
  const content = `<div class="sb-loot-editor">
    <div class="sb-loot-picker-preview"><img data-sb-loot-img src="${esc(lootImage(row,source))}" alt=""><div><b>Drop thumbnail</b><small>${row.uuid ? "Uses the linked Item art by default." : "Optional image for a custom drop."}</small></div></div>
    <div class="sb-loot-image-field"><label>Image path <input name="img" type="text" value="${esc(row.img ?? "")}" placeholder="Automatic artwork"></label><button type="button" class="sb-loot-browse" title="Browse Foundry image files"><i class="fas fa-file-image"></i> Browse</button></div>
    ${row.uuid ? `<label class="sb-loot-img-override"><input name="imgOverride" type="checkbox" ${row.imgOverride===true?"checked":""}> Use this image instead of linked Item artwork</label>` : ""}
    <label>Name <input name="item" type="text" value="${esc(row.item)}" required></label>
    <label>Drop on roll <input name="roll" type="text" value="${esc(row.roll ?? "Always")}" required></label>
    <p class="hint">Always, 2-6, 7+, or exact roll (e.g. 12). Each matching row is awarded; overlapping ranges intentionally stack.</p>
    <label>Quantity <input name="quantity" type="text" value="${esc(row.quantity)}" placeholder="1, 1d, 2d6+1"></label>
    <p class="hint">Leave blank for existing quantity text in the name. A new explicit dice quantity rolls only when this row drops.</p>
    <label>Unit price (G) <input name="price" type="number" min="0" value="${esc(suggestedPrice ?? "")}" placeholder="Not set"></label>
    <p class="hint">Blank means no price; 0 means free. Variable or unknown source values are left unset.</p>
    <label>Material card <input name="materialCard" type="text" value="${esc(row.materialCard ?? "")}"></label>
    ${row.uuid ? "<p class=\"hint\">Linked item: preserved as a draggable source reference.</p>" : ""}
    ${source?'<label class="sb-loot-inventory"><input type="checkbox" name="alsoInventory"> Also add to inventory</label><p class="hint">Optional separate copy of this item; the loot entry itself remains a source reference. Already-owned items are not duplicated.</p>':""}
  </div>`;
  const result = await dialog().wait({
    window: { title }, content, position: { width: 485 }, rejectClose: false,
    render: (_e,dlg) => {
      const root=dlg.element ?? _e?.target?.element;
      const field=root?.querySelector("[name=img]"), override=root?.querySelector("[name=imgOverride]");
      const preview=root?.querySelector(".sb-loot-picker-preview img");
      if (!field || !preview) return;
      const refresh=()=>{ preview.setAttribute("src",lootImage({...row,img:field.value,imgOverride:!!override?.checked},source)); };
      field.addEventListener("input",refresh); override?.addEventListener("change",refresh);
      root.querySelector(".sb-loot-browse")?.addEventListener("click",()=>{
        const FP=foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
        if (!FP) return;
        new FP({type:"image",current:lootImagePath(field.value)||lootImage(row,source),callback:(image)=>{
          field.value=image; if(override)override.checked=true; refresh();
        }}).render(true);
      });
      bindLootImageFallback(root);
    },
    buttons: [{ action: "save", label: "Save", icon: "fas fa-check", default: true, callback: (_e,b)=>Object.fromEntries(new FormData(b.form).entries()) },
      { action: "cancel", label: "Cancel" }],
  }).catch(()=>null);
  if (!result || typeof result !== "object") return null;
  const change = editLootRow(row,result);
  if (!change.ok) { warn(change.reason); return null; }
  return {row:change.row,addToInventory:result.alsoInventory===true||result.alsoInventory==="on",source};
}
async function copyLootToInventory(sheet, selection) {
  if(!selection.addToInventory||!gmEdit(sheet)||!acceptsLibraryItem("loot",selection.source))return;
  const item=selection.source;
  if(existingAbilityCopy(actorItems(sheet.actor),item)) {ui.notifications.info?.("Loot saved. This source item is already in inventory.");return;}
  try {
    const copy=embeddedCopySource(item);
    // A new gear copy is never auto-equipped and the loot quantity does not
    // become inventory stock. Preserve source stacking/uses metadata.
    copy.system={...copy.system,equip:false};
    await sheet.actor.createEmbeddedDocuments("Item",[copy]);
  } catch(e) {console.warn("sw25 | optional loot inventory copy",e);warn("Loot saved, but the optional inventory copy could not be added.");}
}
export async function addLibraryItem(sheet, kind, item, {lootIndex=null}={}) {
  if (!editable(sheet) || (kind === "loot" && !game.user.isGM)) return false;
  if (!acceptsLibraryItem(kind,item)) { warn(`This isn't a matching ${kind === "loot" ? "loot item" : kind === "spells" ? "spell" : "feat or ability"}.`); return false; }
  if (kind === "loot") {
    const replacing=Number.isInteger(lootIndex)&&lootIndex>=0;
    const before=replacing?sourceRows(sheet)[lootIndex]:null;
    if(replacing&&!before){warn("That loot row no longer exists.");return false;}
    const draft=replacing?replaceLootItem(before,item):lootFromItem(item);
    const selection=await lootDialog(draft,replacing?"Replace loot source":"Configure loot drop",item);
    if(!selection||!gmEdit(sheet))return false;
    const current=sourceRows(sheet);
    if(replacing){
      if(JSON.stringify(current[lootIndex])!==JSON.stringify(before)){warn("Loot changed while editing; reopen the row.");return false;}
      current[lootIndex]=selection.row;
    }else current.push(selection.row);
    await sheet.actor.update({"system.sb.loot":current});
    await copyLootToInventory(sheet,selection);
    return true;
  }
  if (existingAbilityCopy(actorItems(sheet.actor), item)) { ui.notifications.info(`${item.name} is already on this actor.`); return false; }
  await sheet.actor.createEmbeddedDocuments("Item", [embeddedCopySource(item)]);
  // Spell schools/power remain the rules data of the stat block itself.
  if (kind === "spells") ui.notifications.info("Spell added. If its school is not configured, assign it in the Magic tab and set Magic Power.");
  return true;
}

export async function modularDrop(sheet, event) {
  const target = event.target?.closest?.("[data-sb-library-drop]");
  if (!target) return false;
  event.preventDefault?.(); event.stopPropagation?.();
  const kind = target.dataset.sbLibraryDrop;
  if (!editable(sheet) || (kind === "loot" && !game.user.isGM)) { warn("Switch to Edit mode to change this library."); return true; }
  const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
  if (data?.type !== "Item" || !data.uuid) { warn("Drop an Item from a compendium or the Items sidebar."); return true; }
  let item;
  try { item = await fromUuid(data.uuid); } catch {}
  if (!item || !item.testUserPermission?.(game.user,"LIMITED") && !game.user.isGM && !item.isOwner) { warn("Item not found or not accessible."); return true; }
  const rawIndex=target.dataset.sbLootIndex;
  const lootIndex=kind==="loot"&&typeof rawIndex==="string"&&/^\d+$/.test(rawIndex)?Number(rawIndex):null;
  await addLibraryItem(sheet,kind,item,{lootIndex});
  return true;
}

export async function modularAction(sheet, action, element) {
  if (!action?.startsWith("sb-lib-")) return false;
  if (action === "sb-lib-spell-post") {
    if (!sheet.isEditable || !sheet.actor.isOwner) return true;
    const uuid=element.dataset.uuid;
    const docs=await sheet._sbSpellDocs();
    const doc=docs.find(d=>uuid&&d.uuid===uuid);
    if (!doc || doc.type!=="spell") {warn("Spell source not found.");return true;}
    const gmOnly=castIsWhisper(spellMeta(doc),sheet.actor.getFlag(SYS,"sbSpellGmOnly")??{});
    const info=spellInfo(doc);
    let actual=doc;
    try { actual=await fromUuid(uuid) ?? doc; } catch {}
    info.description=await foundry.applications.ux.TextEditor.implementation.enrichHTML(info.description??"", {relativeTo:actual,secrets:gmOnly&&game.user.isGM});
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:sheet.actor}),content:descCardHTML(info),...(gmOnly?{whisper:[...new Set([game.user.id,...ChatMessage.getWhisperRecipients("GM").map(u=>u.id)])]}:{})});
    return true;
  }
  if (action === "sb-lib-ability-post") {
    if (!sheet.isEditable || !sheet.actor.isOwner) return true;
    const it = sheet.actor.items.get(element.dataset.itemId);
    if (!acceptsLibraryItem("abilities",it)) return true;
    const gmOnly = (sheet.actor.getFlag(SYS,"sbEmbeddedGmOnly") ?? {})[it.id] !== false;
    if (gmOnly && !game.user.isGM) return true;
    const desc = await foundry.applications.ux.TextEditor.implementation.enrichHTML(it.system?.description ?? "", { relativeTo: it, secrets: gmOnly && game.user.isGM });
    const row = abilityRows([it])[0];
    const content = `<div class="sw25-sbskill"><header><img src="${esc(it.img)}" width="32" height="32"> <b>${esc(it.name)}</b> · ${esc(row.kind)} · ${esc(row.timing)}</header><p>${esc(row.caution)}</p>${desc}${itemPowerReferencesHTML(it,{existingContent:desc})}</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({actor:sheet.actor}), content, ...(gmOnly ? {whisper:ChatMessage.getWhisperRecipients("GM").map(u=>u.id)} : {}) });
    return true;
  }
  if (action === "sb-lib-ability-gm") {
    if (gmEdit(sheet)) {
      const it=sheet.actor.items.get(element.dataset.itemId);
      if (acceptsLibraryItem("abilities",it)) {
        const map=sheet.actor.getFlag(SYS,"sbEmbeddedGmOnly") ?? {};
        await sheet.actor.setFlag(SYS,"sbEmbeddedGmOnly",{...map,[it.id]:map[it.id] === false});
      }
    }
    return true;
  }
  if (!editable(sheet)) return true;
  if (action === "sb-lib-pick") {
    const kind = element.dataset.kind;
    if (kind === "loot" && !game.user.isGM) return true;
    const item = await pickLibraryItem(kind);
    if (item) await addLibraryItem(sheet, kind, item);
    return true;
  }
  if (!gmEdit(sheet)) return true;
  const rows = sourceRows(sheet);
  if (action === "sb-lib-loot-new") {
    const selection = await lootDialog({ item:"",roll:"Always",price:null,quantity:"1",materialCard:"" }, "Add custom loot");
    if (selection && gmEdit(sheet)) await sheet.actor.update({"system.sb.loot":[...sourceRows(sheet),selection.row]});
  } else if (action === "sb-lib-loot-edit") {
    const index = Number(element.dataset.index), old = rows[index]; if (!old) return true;
    const selection = await lootDialog(old, "Edit loot drop"); if (!selection || !gmEdit(sheet)) return true;
    const current=sourceRows(sheet);
    if (JSON.stringify(current[index]) !== JSON.stringify(old)) { warn("Loot changed while editing; reopen the row."); return true; }
    current[index]=selection.row; await sheet.actor.update({"system.sb.loot":current});
    await copyLootToInventory(sheet,selection);
  } else if (action === "sb-lib-loot-delete") {
    const index = Number(element.dataset.index), old = rows[index]; if (!old) return true;
    const ok = await dialog().confirm({window:{title:"Remove loot row?"},content:`<p>Remove <b>${esc(old.item)}</b> from this encounter's loot table? The source item is retained.</p>`,rejectClose:false}).catch(()=>false);
    if (!ok || !gmEdit(sheet)) return true;
    const current=sourceRows(sheet);
    if (JSON.stringify(current[index]) !== JSON.stringify(old)) {warn("Loot changed while editing; reopen the row.");return true;}
    current.splice(index,1);await sheet.actor.update({"system.sb.loot":current});
  }
  return true;
}

/** Roll only GM-owned encounter results, including one independent quantity
 * roll for each dropped row that has explicit dice syntax. Links are enriched
 * against resolved compendium IDs; no inventory changes on roll. */
export async function postLootRoll(sheet) {
  if (!game.user.isGM || !sheet.isEditable || !sheet.actor.isOwner) return;
  const view=sheet.actor.system.sbView ?? {};
  const r=await new Roll("2d6").evaluate();
  const got=lootRowsForRoll(sourceRows(sheet), r.total);
  const rolls=[r]; const results=[];
  for (const l of got) {
    const q=parseLootQuantity(l.quantity); let quantity=q?.kind==="legacy"?"As listed":"<b>1</b>";
    if (q?.kind==="dice") {
      const qr=await new Roll(q.formula).evaluate();
      rolls.push(qr); quantity=` × <b>${Math.max(0,qr.total)}</b> <small>(${esc(q.formula)})</small>`;
    } else if (q?.kind==="fixed" && q.value!==1) quantity=` × <b>${q.value}</b>`;
    else if (!q && l.quantity) quantity=` <small>${esc(l.quantity)} (adjudicate)</small>`;
    const source=await resolveLootItem(l);
    const label=String(l.item || source?.name || "?").replace(/[{}\]]/g,"");
    const name=source?.uuid ? `@UUID[${source.uuid}]{${esc(label)}}` : `<b>${esc(label)}</b>`;
    const outcome=l.always||/^always$/i.test(l.roll)?"Always":String(l.roll??"—");
    results.push(`<tr class="sb-loot-chat-row"><td><b>${esc(outcome)}</b></td><td><div class="sb-loot-chat-item"><img data-sb-loot-img src="${esc(lootImage(l,source))}" alt="" width="36" height="36"><div>${name}${l.materialCard?` <small>[${esc(l.materialCard)}]</small>`:""}${l.uuid&&!source?'<small> (source unavailable)</small>':""}</div></div></td><td>${l.price!=null&&l.price!==""?`${esc(l.price)} G/unit`:"—"}</td><td>${quantity}</td></tr>`);
  }
  const content=`<div class="sw25-sbloot"><div class="sw25-gmonly"><i class="fas fa-eye-slash"></i> Whisper · GM only</div><header><b>${esc(sheet.actor.name)}</b> — loot 🎲 2d6 = <b>${r.total}</b></header><table class="sb-loot-chat-table"><thead><tr><th>2d6 Roll</th><th>Loot</th><th>Value</th><th>Quantity</th></tr></thead><tbody>${results.join("") || '<tr><td colspan="4" class="muted">Nothing dropped</td></tr>'}</tbody></table>${view.swordShards ? `<div>Sword Shards: <b>${esc(view.swordShards)}</b></div>`:""}<p class="hint">Results only. Drag linked items to sheets manually; quantity shown above is not automatically transferred.</p></div>`;
  return ChatMessage.create({ speaker:ChatMessage.getSpeaker({actor:sheet.actor}), rolls, content:await foundry.applications.ux.TextEditor.implementation.enrichHTML(content), whisper:ChatMessage.getWhisperRecipients("GM").map(u=>u.id) });
}
