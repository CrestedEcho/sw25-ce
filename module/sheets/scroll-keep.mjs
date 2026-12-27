/**
 * Keep the scroll position of every scrolling region of a sheet across re-renders.
 *
 * Foundry's V1 sheets replace the whole window content on every render (each field change
 * saves the actor and re-renders), so the new scroll containers start at the top. These
 * helpers snapshot scrollTop/scrollLeft per selector (and per match index) before the render
 * and put them back afterwards. Pure DOM, no Foundry globals, so it can be unit tested.
 */

/** Scroll containers of the actor sheets (character v2 layout, docked Equipment Card, NPC/monster). */
export const SHEET_SCROLL_SELECTORS = Object.freeze([
  ".window-content",
  ".sw25v2-form",
  ".eqc-main",
  ".sw-equipcard",
  ".sw-cp-sidebar",
  ".sw-cp-main .sheet-body",
  ".sheet-body",
]);

/** @returns {Record<string, {top:number,left:number}[]>} */
export function captureScroll(root, selectors = SHEET_SCROLL_SELECTORS) {
  const snap = {};
  if (!root?.querySelectorAll) return snap;
  for (const sel of selectors) {
    snap[sel] = Array.from(root.querySelectorAll(sel), (el) => ({ top: el.scrollTop || 0, left: el.scrollLeft || 0 }));
  }
  return snap;
}

/** Re-apply a snapshot. Only non-zero positions are written; returns how many elements were moved. */
export function restoreScroll(root, snap) {
  let moved = 0;
  if (!root?.querySelectorAll || !snap) return moved;
  for (const [sel, list] of Object.entries(snap)) {
    if (!list?.length) continue;
    Array.from(root.querySelectorAll(sel)).forEach((el, i) => {
      const p = list[i];
      if (!p) return;
      if (p.top && el.scrollTop !== p.top) { el.scrollTop = p.top; moved++; }
      if (p.left && el.scrollLeft !== p.left) { el.scrollLeft = p.left; moved++; }
    });
  }
  return moved;
}

/** True when the snapshot holds any non-zero position (nothing to restore otherwise). */
export function hasScroll(snap) {
  return Object.values(snap ?? {}).some((list) => list?.some((p) => p.top || p.left));
}
