/**
 * Ability growth rolls are identified and claimed through their ChatMessage.
 * The GM coordinator serializes choice requests before saving a claim.
 *
 * Flags live under the system scope "sw25-ce" (flags["sw25-ce"].growth). Cards made before
 * ce.31 stored them under the legacy "sw25" scope, which getFlag/setFlag reject for this system,
 * so old data is read raw from message.flags.sw25 and every new write goes to "sw25-ce".
 */
export const GROWTH_SCOPE = "sw25-ce";
export const GROWTH_SOCKET = "system.sw25-ce";
/** Die face (1-6) -> ability key (CRB I p.190). */
export const GROWTH_ABILITIES = ["dex", "agi", "str", "vit", "int", "mnd"];
const OWNER_LEVEL = 3; // CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER

/** The growth record of a message: current scope first, then the legacy "sw25" scope (raw read). */
export function readGrowth(message) {
  return message?.flags?.[GROWTH_SCOPE]?.growth ?? message?.flags?.sw25?.growth ?? null;
}

/** Ability bonus from an ability value (SW2.5: value / 6, rounded down). */
export const abilityBonus = (value) => Math.floor((Number(value) || 0) / 6);

/**
 * One choice per distinct ability rolled: two different dice give two choices, doubles give one.
 * `abilities` maps an ability key to { value, valuegrowth } as on actor.system.abilities.
 */
export function buildGrowthChoices(die1, die2, abilities = {}) {
  const choices = [];
  for (const die of [die1, die2]) {
    const ability = GROWTH_ABILITIES[Number(die) - 1];
    if (!ability || choices.some((c) => c.ability === ability)) continue;
    const a = abilities[ability] ?? {};
    const value = Number(a.value) || 0;
    const mod = abilityBonus(value);
    const after = value + 1;
    const afterMod = abilityBonus(after);
    choices.push({
      ability,
      die: Number(die),
      startingGrowth: Number(a.valuegrowth) || 0,
      value,
      mod,
      after,
      afterMod,
      bonusUp: afterMod > mod,
    });
  }
  return choices;
}

/**
 * Who may pick the growth for an actor: the GM, or a user with OWNER on that actor. Nobody else,
 * so a player cannot raise another player's character from a card in the shared chat.
 */
export function userMayChooseGrowth(user, actor) {
  if (!user || !actor) return false;
  if (user.isGM) return true;
  if (typeof actor.testUserPermission === "function") {
    return Boolean(actor.testUserPermission(user, OWNER_LEVEL));
  }
  return false;
}

export function growthChoiceIsSelectable(growth, ability, startingGrowth) {
  if (!growth || growth.status !== "pending" || growth.selected) return false;
  return growth.candidates?.some(
    (candidate) =>
      candidate.ability === ability &&
      Number(candidate.startingGrowth) === Number(startingGrowth)
  ) ?? false;
}

/** The GM that processes growth choices: the active GM with the lowest id. */
export function electGrowthCoordinator(users) {
  return Array.from(users ?? [])
    .filter((user) => user?.isGM && user.active)
    .sort((a, b) => a.id.localeCompare(b.id))[0] ?? null;
}

/**
 * Send a choice to the elected GM. Foundry never delivers a client's own socket emit back to it,
 * so when this client IS the coordinator the request is handled locally (`handleLocally`).
 */
export function submitGrowthChoiceRequest({ activeGMs, request, emit, notify, currentUserId, handleLocally }) {
  const coordinator = electGrowthCoordinator(activeGMs);

  if (!coordinator) {
    notify("No active GM is available to process this growth choice. No increase was applied.");
    return false;
  }

  const data = { ...request, coordinatorId: coordinator.id };
  if (coordinator.id === currentUserId && typeof handleLocally === "function") handleLocally(data);
  else emit(data);
  return true;
}

/**
 * Build a per-client queue for the elected GM. Claims are persisted before
 * actor updates so a failed or interrupted update cannot reopen the roll.
 */
export function createGrowthChoiceCoordinator({ getMessage, getActor, authorize = () => true }) {
  let queue = Promise.resolve();

  async function process(request) {
    if (!request?.messageId || !request?.rollId || !request?.ability) {
      return { ok: false, reason: "invalid-request" };
    }

    const message = await getMessage(request.messageId);
    const growth = readGrowth(message);
    if (!growth || growth.rollId !== request.rollId) {
      return { ok: false, reason: "invalid-roll" };
    }
    if (growth.status !== "pending" || growth.selected) {
      return { ok: false, reason: "already-claimed" };
    }

    const candidate = growth.candidates?.find((entry) => entry.ability === request.ability);
    if (!candidate) return { ok: false, reason: "invalid-choice" };
    if (Number(candidate.startingGrowth) !== Number(request.startingGrowth)) {
      return { ok: false, reason: "stale-choice" };
    }

    const actor = await getActor(growth.actorUuid);
    if (!actor || !(await authorize(request, message, actor))) {
      return { ok: false, reason: "not-authorized" };
    }

    const ability = actor.system?.abilities?.[candidate.ability];
    const currentGrowth = Number(ability?.valuegrowth);
    if (!ability || !Number.isFinite(currentGrowth)) {
      return { ok: false, reason: "invalid-actor-growth" };
    }
    const valueBefore = Number(ability.value);

    const claimedGrowth = {
      ...growth,
      selected: candidate.ability,
      status: "claimed",
      claimedBy: request.userId,
    };
    try {
      await message.setFlag(GROWTH_SCOPE, "growth", claimedGrowth);
    } catch (error) {
      console.error("sw25-ce | failed to save growth claim", error);
      return { ok: false, reason: "claim-save-failed" };
    }

    try {
      const updated = await actor.update({
        [`system.abilities.${candidate.ability}.valuegrowth`]:
          currentGrowth + 1,
      });
      if (!updated) throw new Error("Actor update returned no updated document");
    } catch (error) {
      try {
        await message.setFlag(GROWTH_SCOPE, "growth", {
          ...claimedGrowth,
          status: "failed",
          failure: "actor-update-failed",
        });
      } catch (flagError) {
        console.error("sw25-ce | failed to save growth failure state", flagError);
      }
      console.error("sw25-ce | growth claim saved but actor update failed", error);
      return { ok: false, reason: "actor-update-failed" };
    }

    // The ability value after the actor re-prepared its data; fall back to before + 1.
    const valueNow = Number(actor.system?.abilities?.[candidate.ability]?.value);
    const appliedValue = Number.isFinite(valueNow) && valueNow !== valueBefore
      ? valueNow
      : Number.isFinite(valueBefore) ? valueBefore + 1 : Number(candidate.after);
    try {
      await message.setFlag(GROWTH_SCOPE, "growth", {
        ...claimedGrowth,
        status: "applied",
        ...(Number.isFinite(appliedValue) ? { appliedValue } : {}),
      });
    } catch (error) {
      // The earlier persisted claim still prevents a second automated award.
      console.error("sw25-ce | growth applied but final state update failed", error);
    }
    return {
      ok: true,
      reason: "applied",
      actorUuid: growth.actorUuid,
      ability: candidate.ability,
      before: currentGrowth,
      after: currentGrowth + 1,
    };
  }

  return function handleGrowthChoice(request) {
    const result = queue.then(() => process(request));
    queue = result.catch(() => undefined);
    return result;
  };
}

/**
 * Display state of a growth card, computed from the persisted flag (pure, so tests can check it).
 * `canChoose` is whether the viewing user may pick (owner or GM). `name(key)` gives the ability's label.
 */
export function growthCardState(growth, { canChoose = false, name = (k) => k } = {}) {
  const candidates = growth?.candidates ?? [];
  const selected = growth?.selected ?? null;
  const buttons = candidates.map((c) => ({
    ability: c.ability,
    selectable: canChoose && growthChoiceIsSelectable(growth, c.ability, c.startingGrowth),
    chosen: Boolean(selected) && c.ability === selected,
    dimmed: Boolean(selected) && c.ability !== selected,
  }));
  let status = [];
  let statusKind = "";
  const chosen = candidates.find((c) => c.ability === selected);
  const label = name(selected);
  if (growth?.status === "failed") {
    status = [{ key: "SW25.Growth.StatusFailed" }];
    statusKind = "failed";
  } else if (growth?.status === "claimed") {
    status = [{ key: "SW25.Growth.StatusClaimed", data: { ability: label } }];
    statusKind = "pending";
  } else if (growth?.status === "applied" && selected) {
    const value = Number.isFinite(Number(growth.appliedValue)) ? Number(growth.appliedValue) : Number(chosen?.after);
    const parts = [];
    if (Number.isFinite(value)) parts.push({ key: "SW25.Growth.StatusRaised", data: { ability: label, value } });
    else parts.push({ key: "SW25.Growth.StatusRaisedNoValue", data: { ability: label } });
    if (chosen && Number.isFinite(value) && abilityBonus(value) > Number(chosen.mod)) {
      parts.push({ key: "SW25.Growth.StatusBonusUp", data: { bonus: abilityBonus(value) } });
    }
    status = parts;
    statusKind = "applied";
  }
  return { buttons, status, statusKind, locked: Boolean(selected) || growth?.status !== "pending" };
}

/* ------------------------------------------------------------------ */
/* Foundry side                                                         */
/* ------------------------------------------------------------------ */

const abilityLabel = (key) => {
  if (!key) return "";
  const uc = key.charAt(0).toUpperCase() + key.slice(1);
  return game.i18n.localize(`SW25.Ability.${uc}.long`);
};
const statusText = (parts) => parts.map((p) => game.i18n.format(p.key, p.data ?? {})).join(" ");

let localGrowthHandler = null;

/** Run a growth choice on the elected GM's client (from the socket or from the GM's own click). */
async function runGrowthChoiceAsGM(handle, data, senderId) {
  if (!game.user.isGM) return;
  const coordinator = electGrowthCoordinator(game.users);
  if (coordinator?.id !== game.user.id) return;

  let result;
  if (!data?.userId || (senderId && senderId !== data.userId)) {
    // The socket tells us who really sent this; a request claiming to be another user is refused.
    result = { ok: false, reason: "not-authorized" };
  } else if (game.user.id !== data.coordinatorId) {
    result = { ok: false, reason: "coordinator-failed" };
  } else {
    try {
      result = await handle(data);
    } catch (error) {
      console.error("sw25-ce | growth choice coordinator failed", error);
      result = { ok: false, reason: "coordinator-failed" };
    }
  }
  const reply = {
    method: "growthChoiceResult",
    requestId: data?.requestId,
    userId: data?.userId,
    messageId: data?.messageId,
    ...result,
  };
  if (data?.userId === game.user.id) notifyGrowthChoiceResult(reply);
  else game.socket.emit(GROWTH_SOCKET, reply);
}

/**
 * Wire the GM coordinator and the socket. `authorize` re-checks on the GM's client that the
 * requesting user is a GM or an owner of the rolled actor.
 */
export function registerGrowthChoiceSocket() {
  const handle = createGrowthChoiceCoordinator({
    getMessage: (id) => game.messages.get(id),
    getActor: (uuid) => fromUuid(uuid),
    authorize: (request, message, actor) => userMayChooseGrowth(game.users.get(request.userId), actor),
  });
  localGrowthHandler = (data) => runGrowthChoiceAsGM(handle, data, game.user.id);
  game.socket.on(GROWTH_SOCKET, (data, senderId) => {
    if (data?.method === "growthChoiceResult") return notifyGrowthChoiceResult(data);
    if (data?.method === "growthChoice") return runGrowthChoiceAsGM(handle, data, senderId);
  });
}

export function registerGrowthChoiceChatHandler() {
  Hooks.on("renderChatMessageHTML", (message, htmlEl) => {
    const growth = readGrowth(message);
    if (!growth?.rollId) return;

    const root = htmlEl instanceof HTMLElement ? htmlEl : htmlEl?.[0];
    if (!root) return;
    const actor = growth.actorUuid ? fromUuidSync(growth.actorUuid, { strict: false }) : null;
    const canChoose = userMayChooseGrowth(game.user, actor);
    const state = growthCardState(growth, { canChoose, name: abilityLabel });
    const buttons = Array.from(root.querySelectorAll(".increase-ability"));
    const notYours = game.i18n.localize("SW25.Growth.NotYours");

    for (const button of buttons) {
      const b = state.buttons.find((x) => x.ability === button.dataset.ability);
      button.disabled = !b?.selectable;
      button.classList.toggle("is-chosen", Boolean(b?.chosen));
      button.classList.toggle("is-dimmed", Boolean(b?.dimmed));
      button.classList.toggle("is-locked", state.locked);
      if (!canChoose && !state.locked) {
        button.dataset.tooltip = notYours;
        button.setAttribute("aria-label", notYours);
        button.classList.add("not-yours");
      }
    }
    root.querySelector(".sw25-growth-hint")?.classList.toggle("hidden", state.locked || !canChoose);
    const status = root.querySelector(".sw25-growth-status");
    if (status) {
      status.textContent = statusText(state.status);
      status.dataset.kind = state.statusKind;
    }

    for (const button of buttons) {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        const current = readGrowth(game.messages.get(message.id) ?? message);
        const ability = event.currentTarget.dataset.ability;
        const startingGrowth = Number(event.currentTarget.dataset.value);
        if (!userMayChooseGrowth(game.user, actor)) {
          ui.notifications.warn(notYours);
          return;
        }
        if (!growthChoiceIsSelectable(current, ability, startingGrowth)) return;
        for (const b of buttons) b.disabled = true;

        const queued = submitGrowthChoiceRequest({
          activeGMs: game.users,
          currentUserId: game.user.id,
          handleLocally: localGrowthHandler,
          request: {
            method: "growthChoice",
            requestId: foundry.utils.randomID(),
            userId: game.user.id,
            messageId: message.id,
            rollId: current.rollId,
            ability,
            startingGrowth,
          },
          emit: (data) => game.socket.emit(GROWTH_SOCKET, data),
          notify: (text) => ui.notifications.error(text),
        });
        if (!queued) {
          for (const b of buttons) {
            b.disabled = !growthChoiceIsSelectable(current, b.dataset.ability, b.dataset.value);
          }
        }
      });
    }
  });
}

export function notifyGrowthChoiceResult(data) {
  if (data.userId !== game.user.id) return;
  if (data.ok) {
    ui.notifications.info("Growth ability increase applied.");
    return;
  }

  const messages = {
    "invalid-request": "The growth choice request was invalid.",
    "invalid-roll": "This growth roll could not be found.",
    "already-claimed": "A choice has already been recorded for this growth roll.",
    "invalid-choice": "That ability was not one of the choices for this growth roll.",
    "invalid-actor-growth": "The actor's ability growth data is invalid; no increase was applied.",
    "not-authorized": "Only this character's owner or the GM can choose its growth.",
    "stale-choice": "The requested ability value did not match this growth roll; no increase was applied.",
    "claim-save-failed": "The growth choice could not be saved, so no increase was applied.",
    "actor-update-failed": "The choice was saved but the ability increase failed. The roll remains claimed; ask the GM to resolve it.",
    "coordinator-failed": "The GM could not process this growth choice. Check the chat card before trying again.",
  };
  ui.notifications.warn(messages[data.reason] ?? "The growth choice was rejected.");
}

export async function growthCheck(actor) {
  const rollMode = globalThis.sw25RollMode();
  // Two separate d6 (growth never adds them). The Roll stays on the message for Dice So Nice.
  const roll = new Roll("2d6");
  await roll.evaluate();

  const die1 = roll.dice[0].results[0].result;
  const die2 = roll.dice[0].results[1].result;
  const choices = buildGrowthChoices(die1, die2, actor.system.abilities);
  const label = (die) => abilityLabel(GROWTH_ABILITIES[die - 1]);

  const chatContent = await foundry.applications.handlebars.renderTemplate(
    "systems/sw25-ce/templates/roll/growth-card.hbs",
    {
      dice: [die1, die2],
      mapping: (die1 === die2
        ? [`${die1} = ${label(die1)}`]
        : [`${die1} = ${label(die1)}`, `${die2} = ${label(die2)}`]).join(", "),
      doubles: die1 === die2,
      choices: choices.map((c) => ({ ...c, name: abilityLabel(c.ability) })),
    }
  );

  const growth = {
    rollId: foundry.utils.randomID(),
    actorUuid: actor.uuid,
    dice: [die1, die2],
    candidates: choices.map(({ ability, startingGrowth, value, mod, after, afterMod }) => ({
      ability, startingGrowth, value, mod, after, afterMod,
    })),
    selected: null,
    status: "pending",
  };
  await ChatMessage.create({
    user: game.user.id,
    speaker: ChatMessage.getSpeaker({ actor }),
    content: chatContent,
    rollMode,
    rolls: [roll],
    flags: {
      [GROWTH_SCOPE]: { growth },
      sw25: { actor: `${actor._id}`, selfCheck: true },
    },
  });
}
