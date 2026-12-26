import { rollMessageData } from "../rules/dice-fx.mjs";

const finiteNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** The prepared lootbonus already includes the sheet modifier, Active Effects and rule grants.
 * Legacy/non-character data without a prepared bonus falls back to the sheet + effects. */
export function lootRollBonus(system = {}) {
  return system.lootbonus != null
    ? finiteNumber(system.lootbonus)
    : finiteNumber(system.lootmod) + finiteNumber(system.eflootmod);
}

export function lootDiceFormula(system = {}) {
  const bonus = lootRollBonus(system);
  return "2d6" + (bonus > 0 ? "+" + bonus : bonus < 0 ? String(bonus) : "");
}

/** Plain roll from the character's own sheet. No target, table, or item mutations. */
export async function rollPlainLoot(actor) {
  const roll = await new Roll(lootDiceFormula(actor.system), actor.getRollData()).evaluate();
  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/sw25-ce/templates/roll/loot-roll.hbs",
    { formula: roll.formula, tooltip: await roll.getTooltip(), total: roll.total }
  );
  return ChatMessage.create(rollMessageData({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: game.i18n.localize("SW25.V2.RollLoot"),
    content,
    rolls: [roll],
    flags: { sw25: { selfCheck: true, apply: "-" } },
  }));
}

/**
 * Execute  Loot roll event and return the result.
 */
export async function lootRoll(actor) {
  const actorId = actor.id;
  const actorData = actor.system;
  const actorName = actor.name;

  const lootlist = actorData.loot;
  const lootLines = lootlist
    .split(/<br>|<\/?p>/)
    .filter((line) => line.trim() !== "");

  const lootitems = lootLines.map((line) => {
    const cleanedLine = line.replace(/<[^>]*>/g, "").trim();
    const [rangePart, itemPart] = cleanedLine.split(/[：:]/);
    const rangPartNum = rangePart.replace(/[０-９]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
    });
    const rangeMatch = rangPartNum.trim().match(/^(\d+)?[ー－～~-](\d+)?$/);
    let range = {};
    if (rangeMatch) {
      range = {
        min: rangeMatch[1] ? parseInt(rangeMatch[1], 10) : 0,
        max: rangeMatch[2] ? parseInt(rangeMatch[2], 10) : 100,
      };
    } else {
      range = {
        min: "etc",
        max: "etc",
      };
    }
    return {
      range: range,
      item: itemPart ? itemPart.trim() : "",
    };
  });

  const speaker = ChatMessage.getSpeaker({ actor: actor });
  const rollMode = globalThis.sw25RollMode();
  //let label = game.i18n.localize("SW25.Monster.Loot");

  let chatData = {
    speaker: speaker,
    //flavor: label,
    rollMode: rollMode,
  };

  chatData.content = await foundry.applications.handlebars.renderTemplate(
    "systems/sw25-ce/templates/roll/lootlist.hbs",
    {
      flavor: actorName,
      lootlist: lootlist,
    }
  );

  chatData.flags = {
    sw25: {
      actorId: actorId,
      loot: lootitems,
      name: actorName,
      lootlist: lootlist,
    }
  };

  ChatMessage.create(chatData);
}
