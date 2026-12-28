import { effectInitPC } from "../sw25.mjs";
import * as CSD from "../rules/combat-sides.mjs";
import { combatantSide, turnEntries, postCombatNotice } from "../rules/combat-tracker.mjs";
import {evaluateCombatantInitiative} from "../rules/npc-initiative.mjs";

const SYS = "sw25-ce";
/** Natural dice of a 2d6 roll (for the double-1 rule), [] when not a dice roll (fixed monster values). */
export function naturalDice(roll) {
  return (roll?.dice ?? []).flatMap((d) => (d.results ?? []).filter((r) => r.active !== false).map((r) => Number(r.result)));
}

/**
 * SW2.5 combat. Foundry's own turn order stays authoritative (combat.turn / combat.round), so the core turn marker
 * and highlight modules keep working. sw25-ce only changes the ORDER of that list (by side, initiative winner on
 * top, manual order inside a side) and which combatant comes next (members of the acting side first).
 * @extends {Combat}
 */
export class SW25Combat extends Combat {
  /**
   * Override rollInitiative to customize initiative rolling.
   * @param {Array|string} ids - The combatant IDs for which to roll initiative.
   */
  async rollInitiative(ids) {
    ids = [].concat(ids);
    const combatants = ids.map((id) => this.combatants.get(id));
    const updates = [];
    for (const combatant of combatants) {
      const actor = combatant?.actor;
      if (!actor) continue;
      const {roll,plan,update}=await evaluateCombatantInitiative(combatant,this);
      updates.push(update);

      // Chat message
      let flavor =
        `${actor.name}` + " - " + game.i18n.localize("SW25.Monster.Preemptive");
      if (actor.type == "character")
        flavor = `${actor.name}` + " - " + effectInitPC;
      else if(plan.mode==="rolled") flavor+=` (Rolled NPC initiative — house rule; fixed ${plan.fixed})`;
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: actor }),
        flavor: flavor,
        ...(plan.mode&&(combatant.hidden||combatant.token?.hidden)?{whisper:ChatMessage.getWhisperRecipients("GM").map(u=>u.id)}:{}),
      });
    }

    // Update combat tracker
    if (updates.length > 0) {
      await this.updateEmbeddedDocuments("Combatant", updates);
    }
    return this;
  }

  /** Core order first (keeps core bookkeeping), then re-sorted by side and the current state recomputed. */
  setupTurns() {
    const core = super.setupTurns();
    try {
      const list = core ?? this.turns ?? [];
      const first = this.flags?.[SYS]?.initiative?.first ?? CSD.PARTY;
      const byId = new Map(list.map((c) => [c.id, c]));
      const entries = list.map((c) => ({ id: c.id, side: combatantSide(c), order: c.flags?.[SYS]?.order, name: c.name }));
      const turns = CSD.sortBySide(entries, first).map((e) => byId.get(e.id));
      this.turns = turns;
      if (typeof this._getCurrentState === "function") this.current = this._getCurrentState(turns[this.turn]);
      return turns;
    } catch (e) {
      console.warn("sw25 | side order", e);
      return core;
    }
  }

  /** Initiative winner or a manual-order change re-sorts the list on every client. */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (changed?.flags?.[SYS] !== undefined) this.setupTurns();
  }

  _onUpdateDescendantDocuments(parent, collection, documents, changes, options, userId) {
    super._onUpdateDescendantDocuments(parent, collection, documents, changes, options, userId);
    if (changes?.some?.((c) => c?.flags?.[SYS]?.order !== undefined)) this.setupTurns();
  }

  /** End turn: mark the current combatant done this round, then the next one who has not acted on the acting side,
   *  then the other side; the round ends (core nextRound) only when both sides are done. */
  async nextTurn() {
    if (!(this.round > 0) || !this.turns?.length) return super.nextTurn();
    const round = this.round;
    const turn = this.turn ?? 0;
    const cur = this.combatant;
    if (cur && cur.isOwner && !CSD.isDone(cur.getFlag(SYS, "doneRound"), round)) {
      try { await cur.setFlag(SYS, "doneRound", round); } catch (e) { console.warn("sw25 | mark done", e); }
    }
    const entries = turnEntries(this, { doneId: cur?.id });
    const curIdx = this.turns.findIndex((t) => t.id === cur?.id);
    const next = CSD.nextTurnIndex(entries, curIdx < 0 ? turn : curIdx, { skipDefeated: !!this.settings?.skipDefeated });
    if (next < 0) return this.nextRound();
    const updateData = { round, turn: next };
    let delta = CONFIG.time?.turnTime ?? 0;
    try { if (typeof this.getTimeDelta === "function") delta = this.getTimeDelta(round, turn, round, next); } catch (e) { /* core default */ }
    const updateOptions = { direction: 1, worldTime: { delta } };
    Hooks.callAll("combatTurn", this, updateData, updateOptions);
    await this.update(updateData, updateOptions);
    return this;
  }

  /** Going back a turn re-opens that combatant for this round. */
  async previousTurn() {
    const out = await super.previousTurn();
    const c = this.combatant;
    if (c?.isOwner && CSD.isDone(c.getFlag(SYS, "doneRound"), this.round)) {
      try { await c.setFlag(SYS, "doneRound", 0); } catch (e) { console.warn("sw25 | reopen", e); }
    }
    return out;
  }

  /** Start: one "Combat begins!" notice to everyone (never on later rounds). */
  async startCombat() {
    const out = await super.startCombat();
    try { await postCombatNotice(this); } catch (e) { console.warn("sw25 | combat notice", e); }
    return out;
  }
}
