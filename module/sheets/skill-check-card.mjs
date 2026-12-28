export async function postSkillCheckCard(actor, { title, head, parts, roll }) {
  const d = head.fixed ? null : (roll.dice?.[0]?.total ?? roll.terms?.[0]?.total);
  const tooltip = await roll.getTooltip();
  const R = foundry.applications.handlebars.renderTemplate;
  const skcHead = await R("systems/sw25-ce/templates/roll/skill-check-head.hbs", {
    title, ...head, parts: parts.map((p) => ({ ...p, valueText: p.value < 0 ? `${p.value}` : `+${p.value}` })) });
  const body = await R("systems/sw25-ce/templates/roll/roll-check.hbs", {
    formula: roll.formula, tooltip, total: roll.total, critical: d === 12 ? 1 : null, fumble: d === 2 ? 1 : null, apply: "-", checktype: "", selfCheck: true });
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), flavor: title, rollMode: globalThis.sw25RollMode?.(), rolls: [roll], content: skcHead + body,
    flags: { sw25: { total: roll.total, orgtotal: roll.total, formula: roll.formula, rolls: roll, tooltip, apply: "-", checktype: "", selfCheck: true, skcHead, skillCheck: head.checkId ?? null } },
  });
}
