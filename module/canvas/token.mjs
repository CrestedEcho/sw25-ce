/**
 * sw25-ce: Custom Foundry Token class for stacked multi-part HP/MP bars.
 *
 * - Characters and single-part monsters/NPCs use Foundry's native 2 bars (now synced
 *   to real stat-block values via syncStatBlockTokenBars).
 * - Multi-part monsters/NPCs (2+ parts) draw a compact stacked bar panel below the token:
 *   all HP bars first (core part highlighted in gold with ★, 0-HP parts dimmed as DISABLED),
 *   and all MP bars (for parts with max MP > 0) below them in blue.
 * - Numbers are shown only to GMs and actor owners (canSeePartHp); players see fill ratios
 *   and DISABLED states without exact HP/MP figures.
 */
import { buildMultiPartBars, barFillColor, shouldShowMpBars, isMpAttribute } from "../rules/token-bars.mjs";
import { canSeePartHp } from "../rules/part-pick.mjs";

const BaseToken = foundry?.canvas?.placeables?.Token ?? globalThis.Token;

export class SW25Token extends BaseToken {
  /** @override */
  drawBars() {
    const actor = this.actor;
    const displayBars = this.document?.displayBars;
    const NONE = globalThis.CONST?.TOKEN_DISPLAY_MODES?.NONE ?? 0;

    if (!actor || displayBars === NONE) {
      this._clearMultiPartBars();
      if (this.bars) this.bars.visible = false;
      return;
    }

    let showEnemyMpBars = false;
    try { showEnemyMpBars = !!game.settings?.get?.(game.system?.id ?? "sw25-ce", "showEnemyMpBars"); } catch { /* setting not yet registered */ }
    const includeMp = shouldShowMpBars(actor, game.user, { showEnemyMpBars });

    const entries = buildMultiPartBars(actor, { includeMp });
    if (!entries) {
      this._clearMultiPartBars();
      const res = super.drawBars();
      if (!includeMp && this.bars) {
        if (isMpAttribute(this.document?.bar1?.attribute)) this.bars.bar1?.clear?.();
        if (isMpAttribute(this.document?.bar2?.attribute)) this.bars.bar2?.clear?.();
      }
      return res;
    }

    if (!this.bars) return super.drawBars();

    // Clear Foundry's default two bars so they don't overlap the multi-part stack
    this.bars.bar1?.clear?.();
    this.bars.bar2?.clear?.();
    this._drawMultiPartStack(entries);
    this.bars.visible = this._canViewMode(displayBars);
  }

  _clearMultiPartBars() {
    const c = this._sw25PartBars;
    if (!c) return;
    for (const child of c.removeChildren()) child.destroy?.({ children: true });
    c.visible = false;
  }

  _drawMultiPartStack(entries) {
    if (!this._sw25PartBars) {
      this._sw25PartBars = new PIXI.Container();
      this._sw25PartBars.name = "sw25PartBars";
      this.bars.addChild(this._sw25PartBars);
    }
    const container = this._sw25PartBars;
    for (const child of container.removeChildren()) child.destroy?.({ children: true });
    container.visible = true;

    const showNumbers = canSeePartHp(game.user, this.actor);
    const grid = canvas?.dimensions?.size || 100;
    const panelW = Math.max(Math.round(this.w * 1.15), Math.round(grid * 1.45), 140);
    const rowH = Math.max(10, Math.round(grid * 0.13));
    const gap = Math.max(2, Math.round(rowH * 0.24));
    const padX = Math.max(5, Math.round(rowH * 0.45));
    const padY = Math.max(4, Math.round(rowH * 0.35));
    const labelW = Math.round(panelW * 0.37);
    const trackX = padX + labelW + 4;
    const trackW = Math.max(48, panelW - trackX - padX);
    const fontSize = Math.max(8, Math.round(rowH * 0.78));
    const numFontSize = Math.max(7.5, Math.round(rowH * 0.72));

    // Add a small extra separator gap between the HP group and the MP group
    const firstMp = entries.findIndex((e) => e.kind === "mp");
    const groupGap = firstMp > 0 ? Math.max(3, Math.round(gap * 1.25)) : 0;
    const totalH = padY * 2 + entries.length * rowH + Math.max(0, entries.length - 1) * gap + groupGap;

    const x0 = Math.round((this.w - panelW) / 2);
    const y0 = Math.round(this.h + 2);
    container.position.set(x0, y0);

    const g = new PIXI.Graphics();
    // Panel backdrop
    g.beginFill(0x0c0e12, 0.8);
    g.lineStyle(1, 0xffffff, 0.14);
    g.drawRoundedRect(0, 0, panelW, totalH, 5);
    g.endFill();

    const TextCls = foundry?.canvas?.containers?.PreciseText ?? globalThis.PreciseText ?? PIXI.Text;
    const fontFamily = CONFIG?.defaultFontFamily || "Signika";

    let y = padY;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (i === firstMp && groupGap > 0) y += groupGap;

      const isDeadHp = e.kind === "hp" && e.disabled;
      const borderColor = e.isCore && e.kind === "hp" ? 0xd4a648 : isDeadHp ? 0x363942 : 0x2b303a;
      const borderAlpha = e.isCore && e.kind === "hp" ? 0.95 : 0.85;

      // Track background
      g.beginFill(isDeadHp ? 0x17181d : 0x0d0f13, 0.95);
      g.lineStyle(1, borderColor, borderAlpha);
      g.drawRoundedRect(trackX, y, trackW, rowH, 2.5);
      g.endFill();

      // Fill bar
      if (e.ratio > 0) {
        const fillW = Math.max(2, Math.round((trackW - 2) * e.ratio));
        g.beginFill(barFillColor(e), 0.95);
        g.lineStyle(0);
        g.drawRoundedRect(trackX + 1, y + 1, fillW, Math.max(1, rowH - 2), 1.5);
        g.endFill();
      }

      // Left label (prefix ★ for core HP, "MP" tag if needed)
      const prefix = e.kind === "hp" && e.isCore ? "★ " : e.kind === "mp" ? "MP " : "";
      const rawLabel = `${prefix}${e.label}`;
      const shortLabel = rawLabel.length > 11 ? `${rawLabel.slice(0, 10)}…` : rawLabel;
      const labelColor =
        e.kind === "mp" ? 0x8cc2ff : e.isCore ? 0xffd670 : isDeadHp ? 0x888f9c : 0xe2e6ee;

      const lbl = new TextCls(shortLabel, {
        fontFamily,
        fontSize,
        fontWeight: "700",
        fill: labelColor,
        stroke: 0x000000,
        strokeThickness: 2,
      });
      lbl.anchor.set(0, 0.5);
      lbl.position.set(padX, y + rowH / 2);
      container.addChild(lbl);

      // Value / status text inside bar
      let barText = "";
      if (isDeadHp) {
        barText = showNumbers ? `${e.value}/${e.max} · DISABLED` : "DISABLED";
      } else if (showNumbers) {
        barText = `${e.value} / ${e.max}`;
      }
      if (barText) {
        const val = new TextCls(barText, {
          fontFamily,
          fontSize: isDeadHp ? Math.max(7, numFontSize - 0.5) : numFontSize,
          fontWeight: "700",
          fill: isDeadHp ? 0x9aa2b2 : 0xffffff,
          stroke: 0x000000,
          strokeThickness: 2,
        });
        val.anchor.set(0.5, 0.5);
        val.position.set(trackX + trackW / 2, y + rowH / 2);
        container.addChild(val);
      }

      y += rowH + gap;
    }

    container.addChildAt(g, 0);
  }
}

/** Redraw bars on any active tokens for this actor when stat-block parts change. */
export function refreshTokensForActor(actor) {
  if (!actor || !globalThis.canvas?.ready) return;
  try {
    const tokens = typeof actor.getActiveTokens === "function" ? actor.getActiveTokens(true, true) : [];
    for (const t of tokens) {
      const obj = t?.object ?? t;
      if (typeof obj?.drawBars === "function") obj.drawBars();
    }
  } catch (err) {
    console.warn("sw25-ce | token bar refresh failed", err);
  }
}
