/**
 * sw25-ce: SW2.5 Death Check (PURE evaluation + Foundry roll helper).
 *
 * When a PC's HP drops to 0 or below, they fall unconscious and roll a Death Check:
 *   2d6 + Fortitude (Life Resistance) vs Target Number = |HP|
 * Standard SW2.5 rules apply: double 1 is an automatic failure, double 6 is an automatic success.
 */
const num = (v) => {
  if (v == null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Resolve Fortitude (Life Resistance) bonus from the actor's ResVit check item or derived stats. */
export function fortitudeBonus(actor, resVitName = null) {
  const want = resVitName ?? globalThis.game?.i18n?.localize?.("SW25.Config.ResVit") ?? "Fortitude";
  const items = actor?.items ? [...actor.items] : [];
  const vitItem = items.find((i) => i?.type === "check" && (i.name === want || /^fortitude$/i.test(String(i.name ?? ""))));
  if (vitItem && vitItem.system?.checkbase != null && vitItem.system?.checkbase !== "") {
    return num(vitItem.system.checkbase);
  }
  const sys = actor?.system ?? {};
  const adv = num(sys.attributes?.advlevel?.value);
  const vitMod = num(sys.abilities?.vit?.advbase ?? Math.floor(num(sys.abilities?.vit?.value) / 6));
  const eff = num(sys.effect?.vitres);
  return adv + vitMod + eff;
}

/** UI state for the Death Check button on a PC sheet (hidden whenever HP > 0 or Fellow). */
export function deathCheckState(actor, resVitName = null) {
  if (!actor || actor.type !== "character" || actor.system?.toFellow) {
    return { show: false, tn: 0, fortitude: 0 };
  }
  const raw = actor.system?.hp?.value;
  if (raw == null || raw === "") return { show: false, tn: 0, fortitude: 0 };
  const hp = Number(raw);
  if (!Number.isFinite(hp) || hp > 0) return { show: false, tn: 0, fortitude: 0 };
  return {
    show: true,
    tn: Math.max(0, Math.abs(Math.trunc(hp))),
    fortitude: fortitudeBonus(actor, resVitName),
  };
}

/**
 * Evaluate a 2d6 + bonus Death Check against TN = |HP|.
 * @param {number[]} dice Two d6 results
 * @param {number} bonus Fortitude bonus
 * @param {number} tn Target number (|HP|)
 */
export function evaluateDeathCheck(dice, bonus, tn) {
  const d1 = num(dice?.[0]);
  const d2 = num(dice?.[1]);
  const sum = d1 + d2;
  const total = sum + num(bonus);
  const target = Math.max(0, num(tn));

  if (d1 === 1 && d2 === 1) {
    return { outcome: "auto-fail", success: false, auto: true, total, target, dice: [d1, d2] };
  }
  if (d1 === 6 && d2 === 6) {
    return { outcome: "auto-success", success: true, auto: true, total, target, dice: [d1, d2] };
  }
  const success = total >= target;
  return { outcome: success ? "success" : "fail", success, auto: false, total, target, dice: [d1, d2] };
}

/** Roll a Death Check for a downed character and post the result to chat. */
export async function rollDeathCheck(actor, { RollCls = globalThis.Roll, Chat = globalThis.ChatMessage } = {}) {
  const st = deathCheckState(actor);
  if (!st.show) return null;
  const sign = st.fortitude >= 0 ? `+ ${st.fortitude}` : `- ${Math.abs(st.fortitude)}`;
  const roll = await new RollCls(`2d6 ${sign}`).evaluate();
  const d6 = roll.dice?.[0]?.results?.map((r) => r.result) ?? [];
  const res = evaluateDeathCheck(d6, st.fortitude, st.tn);

  const badge =
    res.outcome === "auto-success"
      ? "Auto-Success (Double 6 — Survives, Unconscious)"
      : res.outcome === "success"
        ? "Success (Survives, Unconscious)"
        : res.outcome === "auto-fail"
          ? "Auto-Failure (Double 1 — Character Dies)"
          : "Failure (Character Dies)";
  const cls = res.success ? "sw25-dc-ok" : "sw25-dc-fail";
  const flavor =
    `<div class="sw25-death-card">` +
    `<b>Death Check</b> (Fortitude vs TN ${res.target})` +
    `<div class="sw25-death-res ${cls}">${badge}</div>` +
    `</div>`;

  await roll.toMessage({
    speaker: Chat?.getSpeaker?.({ actor }),
    flavor,
  });
  return res;
}
