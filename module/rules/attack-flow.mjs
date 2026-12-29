/**
 * sw25-ce attack flow (Foundry glue): attack card (Accuracy / Evasion / Damage buttons) and the damage card
 * (breakdown + Apply panel for the live selected tokens, else the user's own character).
 * Numbers and HTML come from the pure attack-card.mjs / damage-card.mjs.
 */
import { check, pcEvasion, monsterCheck, readRoll, attackCardHTML, checkRollHTML, contest, linkedRolls, accuracyOutcomes, outcomeLinesHTML } from "./attack-card.mjs";
import { activeStun, stunnedEvasionResult } from "./stunned-evasion.mjs";
import { rollMessageData, currentRollMode } from "./dice-fx.mjs";
import { damageBreakdown, damageCardHTML, applyPanelHTML, applyRow, validMult } from "./damage-card.mjs";
import { formatDamage } from "./damage-display.mjs";
import { parseSbDamage } from "./sb-play.mjs";
import { additiveRollSources } from "./roll-sources.mjs";
import { dualWieldPlan } from "./dual-wield.mjs";
import { pcWeaponBattle, PTI, weaponDamageKind } from "./weapon-battle.mjs";
import { powerRollRow } from "./power-lookup.mjs";
import { startPowerChain, continuePowerChain, summarizePowerChain } from "../helpers/powerroll.mjs";
import { powerTableFor, parsePowerCommand } from "./power-command.mjs";
import { resolveTargetTokens } from "../helpers/target-chips.mjs";
import { targetDefense, weakBonus, applyHitsToActor, postApplyResults } from "./apply-damage.mjs";
import { annotateAttackCard, afterWeaponDamage, consumeFeatAction } from "./combat-ui.mjs";
import { sbParts, isMultiPart, defaultPart, partIndex as clampPart, partSelectHTML, partPicksFrom, pickFor, partsFromChoice, canSeePartHp, ALL_PARTS } from "./part-pick.mjs";

const SYS = "sw25-ce";
const SOCKET = "system.sw25-ce";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const gmOnline = () => game.users.some((u) => u.isGM && u.active);
const inFlight = new Set();
const diceOf = (roll) => (roll?.dice?.[0]?.results ?? []).filter((r) => r.active !== false).map((r) => r.result);

function corePart(actor) {
  const parts = actor?.system?.sbView?.parts ?? [];
  return parts.find((p) => p.isCore) ?? parts[0] ?? null;
}
function evasionFor(actor, part = null) {
  if (!actor) return null;
  if (actor.type === "character") return pcEvasion(actor.system, actor.flags?.["sw25-ce"]?.modWhy ?? {},additiveRollSources(actor));
  if (actor.system?.sb) {
    const p = part == null ? corePart(actor) : sbParts(actor)[part];
    return p ? monsterCheck(part == null ? "Evasion" : `Evasion (${p.name || "Part"})`, p.evasion) : null;
  }
  return null;
}
/** Multi-part defender: ask which part dodges (2d6 + that part's Evasion Standard Value). null = cancelled. */
export async function pickEvasionPart(actor, preferred) {
  const parts = sbParts(actor); const DV2 = foundry.applications?.api?.DialogV2;
  if (!DV2) return defaultPart(parts, preferred);
  const content = `<p>${esc(actor.name)} has several parts. Which part rolls Evasion?</p><label>Part ${partSelectHTML(parts, preferred, { cls: "sw25-eva-part", allOption: false, showHp: canSeePartHp(game.user, actor) })}</label>`;
  const v = await DV2.prompt({ window: { title: `Evasion: ${actor.name}` }, content,
    ok: { label: "Roll Evasion", callback: (_e, b) => Number(b.form.elements.part.value) }, rejectClose: false }).catch(() => null);
  return v == null || !Number.isInteger(v) ? null : clampPart(parts, v);
}
/** Part picks remembered from this attack's Evasion rolls (for the damage card's Apply part picker). */
function evasionPartPicks(cardId) {
  if (!cardId) return {};
  const evs = game.messages.contents.map((m) => rollFlag(m)).filter((x) => x?.kind === "evasion" && x.cardId === cardId);
  return partPicksFrom(evs);
}

/** Attack data for one PC weapon by item id (default: the Accuracy-tile weapon). null + warning when none. */
async function pcAttackData(actor, itemId = null) {
  const sys = actor.system; const id = itemId ?? sys.itemid; const item = id ? actor.items.get(id) : null;
  if (!item || item.type !== "weapon") { ui.notifications.warn(game.i18n.localize("SW25.V2.NeedWeapon")); return null; }
  const b = item.system._battle ?? pcWeaponBattle(item.system, sys);
  const label = formatDamage(b.power, b.crit, b.bonus);
  const damage = { kind:b.kind??weaponDamageKind(item.system),type: "power", formula: b.formula, pt: [...(b.pt ?? [])], label, bonusParts: b.dmgParts ?? [], critParts:b.critParts,powerRollParts:b.powerRollParts,criticalRayParts:b.criticalRayParts };
  const desc = item.system.description ? await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description, { relativeTo: item }) : "";
  const state = { name: item.name, img: item.img, sub: [item.system.category, item.system.usage].filter(Boolean).join(" · "), desc, acc: check("Accuracy", b.acc, b.accParts ?? []), damageLabel: `${label} (power / crit / bonus)`, powerReference: powerRollRow(b.pt,{journal:game.sw25?.referencePowerTable}) };
  const resuse = item.system.autouseres && item.system.resuse ? { id: item.system.resuse, n: Number(item.system.resusequantity) || 0 } : null;
  return { state, damage, itemId: item.id, item, resuse };
}
/** Damage tile / Weapons list Damage button: roll that weapon's damage straight to a damage card. */
export async function rollWeaponDamage(actor, { itemId = null } = {}) {
  const w = await pcAttackData(actor, itemId); if (!w) return;
  const msg = await postDamageCard(actor, w);
  await afterWeaponDamage(actor, w.item);
  return msg;
}
/**
 * Weapons list / item card click on a character's weapon: post the card for THAT weapon (by item id, so
 * duplicate names are fine). The Accuracy-tile choice (system.hitweapon) is left alone.
 * route: "attack" (attack card) or "damage" (damage card).
 */
export async function attackWithWeapon(actor, item, route) {
  if (!actor || !item) return;
  if (!actor.isOwner) return ui.notifications.warn(`Only the owner of ${actor.name} can attack with ${item.name}.`);
  return route === "damage" ? rollWeaponDamage(actor, { itemId: item.id }) : postAttackCard(actor, { itemId: item.id });
}
// For a stat-block attack the public declaration contains no numerical stats.
 // Re-read the GM-owned stat block when its actual Accuracy/Damage button runs.
function npcAttackData(actor, partIndex) {
  const p=actor.system?.sbView?.parts?.[partIndex];
  if(!p)return null;
  const acc=monsterCheck("Accuracy",p.accuracy),d=parseSbDamage(p.damage);
  return {state:{name:`${actor.name}${p.name?`: ${p.name}`:""}`,img:actor.img,sub:"Attack",acc,damageLabel:d?`Damage ${p.damage}`:"No damage on the stat block"},damage:d?{type:"dice",formula:d.formula,text:p.damage}:null};
}
const gmWhisper=()=>[...new Set([game.user.id,...ChatMessage.getWhisperRecipients("GM").map(u=>u.id??u)])];
const publicMode=()=>!currentRollMode()||currentRollMode()==="publicroll";
export const publicMonsterRoll=r=>({dice:[],natural:r.natural===2||r.natural===12?r.natural:7,total:r.total});
/** Post the attack card for a PC weapon (opts.itemId, default the Accuracy-tile weapon), or for a stat-block part (opts.partIndex). */
export async function postAttackCard(actor, { partIndex = null, itemId: wantId = null } = {}) {
  let state, damage, itemId = null, resuse = null, item = null;
  if (partIndex != null && actor.system?.sb) {
    if(!actor.isOwner)return ui.notifications.warn("Only the actor owner may declare its attack.");
    const data=npcAttackData(actor,partIndex);if(!data?.state.acc)return ui.notifications.warn("No Accuracy on this stat block.");
    // The public card has only the actor/part selector, never standard values
    // or damage dice expressions. The same GM button re-reads them on demand.
    state={...data.state,acc:null,damageLabel:data.damage?"":"No damage on the stat block"};
    damage=null;
  } else {
    const w = await pcAttackData(actor, wantId); if (!w) return;
    ({ state, damage, itemId, resuse, item } = w);
  }
  const dual=actor.type==="character"&&itemId ? dualWieldPlan(actor,itemId):null;
  if(dual)state.dualOffer={nextName:dual.nextName,penalty:dual.penalty};
  const hiddenNpc=partIndex!=null&&!!actor.system?.sb;
  const flag = { hiddenNpc, dual, resuse, actorId: actor.id, tokenId: actor.token?.id ?? actor.getActiveTokens?.()[0]?.id ?? null, itemId, partIndex, damage, state };
  const msg = await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: attackCardHTML(state), flags: { [SYS]: { attack: flag } } });
  if (itemId) await annotateAttackCard(actor, msg?.id, "hit", item);
  return msg;
}

const rollFlag = (m) => m?.getFlag?.(SYS, "attackRoll") ?? m?.flags?.[SYS]?.attackRoll ?? null;
const linkedFor = (cardId) => linkedRolls(game.messages.contents.map((m) => ({ id: m.id, flag: rollFlag(m) })).filter((m) => m.flag), cardId);

/** Roll a 2d6 check and post it as its own roll message (dice sound + Dice So Nice + roll mode come from core). */
async function postCheckRoll(card, kind, chk, { actor, who, outs = [], note = "", extra = {} }) {
  const stun=kind==="evasion"?activeStun(actor):null;
  if(stun&&!actor.isOwner)return;
  const r = stun?null:await new Roll(chk.formula).evaluate();
  const roll = stun?stunnedEvasionResult():readRoll(diceOf(r), r.total);
  // Remove before publishing: the next Evasion check is no longer stunned.
  if(stun)await actor.deleteEmbeddedDocuments("ActiveEffect",[stun.id]);
  const f = card.getFlag(SYS, "attack");
  const html = checkRollHTML({ kind, title: f.state.name, who, chk, roll, outs: typeof outs === "function" ? outs(roll) : outs, note: typeof note === "function" ? note(roll) : note });
  const data = rollMessageData({ speaker: ChatMessage.getSpeaker({ actor }), content: html, rolls: r?[r]:[],
    flags: { [SYS]: { attackRoll: { kind, cardId: card.id, roll, who, ...extra } } } });
  if(actor?.type!=="character"&&actor?.isOwner&&publicMode()){
    // Detailed roll with the real Foundry dice is whispered to GMs.
    const {flags,...details}=data;
    await ChatMessage.create({...details,whisper:gmWhisper(),blind:false});
    // A single public linked result is used for player Evasion comparisons.
    // No formula, die array, or Standard Value is included in its flags.
    const clean=publicMonsterRoll(roll);
    return ChatMessage.create({speaker:data.speaker,content:checkRollHTML({kind,title:f.state.name,who,chk:null,roll:clean,outs:typeof outs==="function"?outs(roll):outs,note:typeof note==="function"?note(roll):note}),flags:{[SYS]:{attackRoll:{kind,cardId:card.id,roll:clean,who,...extra}}},whisper:[]});
  }
  return ChatMessage.create(data);
}

export async function onAccuracy(msg) {
  let f = msg.getFlag(SYS, "attack"); const actor = game.actors.get(f.actorId);
  if (!actor?.isOwner || !msg.isOwner) return ui.notifications.warn("Only the attacker rolls Accuracy.");
  // Ammunition is spent on the first Accuracy roll of a card only (rerolls are free, as before).
  const first = !f.accRolled && !f.state.accRoll && !linkedFor(msg.id).lastAccuracy;
  // Declaration toggles are finalized at the first actual Accuracy roll, not when a description/card is posted.
  // Preserve all existing card choices and dual-wield penalties while refreshing weapon math once.
  let actionWeapon=null;
  if(first&&actor.type==="character"&&f.itemId){
    const live=await pcAttackData(actor,f.itemId);if(!live)return;
    actionWeapon=live.item;
    const acc=f.dualActive?dualAccuracy(live.state,f.dual.penalty,f.state.dualPhase,f.lockedTarget).acc:live.state.acc;
    f={...f,state:{...f.state,acc,damageLabel:live.state.damageLabel,powerReference:live.state.powerReference},damage:live.damage};
    await msg.update({content:attackCardHTML(f.state),[`flags.${SYS}.attack`]:f});
  }
  if (f.resuse && first && !(await spendAmmo(actor, f.resuse))) return;
  const check=f.hiddenNpc?(actor.isOwner?npcAttackData(actor,f.partIndex)?.state.acc:null):f.state.acc;
  if(!check)return ui.notifications.warn("Accuracy unavailable.");
  const out = await postCheckRoll(msg, "accuracy", check, { actor, who: actor.name, note: "Waiting for Evasion…" });
  if (first&&out){
    await msg.setFlag(SYS, "attack.accRolled", true);
    if(actionWeapon)await consumeFeatAction(actor,{kind:"attack",className:actionWeapon.system.checkskill,category:actionWeapon.system.category,usage:actionWeapon.system.usage});
  }
  return out;
}
/** Ammunition / resource used by the weapon (same rule as the old Accuracy roll). False = not enough. */
async function spendAmmo(actor, { id, n }) {
  const it = actor.items.get(id); if (!it || !n) return true;
  const have = Number(it.system.quantity) || 0; const left = have - n; const min = Number(it.system.qmin) || 0;
  if (have < n || left < min) { ui.notifications.warn(game.i18n.localize("SW25.Item.Noresquantitiywarn") + it.name); return false; }
  await it.update({ "system.quantity": left });
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div style="text-align:right">${esc(it.name)}: ${have} >>> ${left}</div>` });
  return true;
}
/** Who rolls Evasion: players use their assigned character; the GM uses the selected token. */
function evaderActor() {
  return evader()?.actor ?? null;
}
/** { actor, token } of whoever is rolling Evasion. */
function evader() {
  if (game.user.isGM) { const t = canvas.tokens?.controlled?.[0]; return t?.actor ? { actor: t.actor, token: t } : null; }
  const c = game.user.character;
  if (c) return { actor: c, token: canvas.tokens?.controlled?.find((t) => t.actor?.id === c.id) ?? c.getActiveTokens?.()[0] ?? null };
  const t = canvas.tokens?.controlled?.find((x) => x.actor?.isOwner); return t ? { actor: t.actor, token: t } : null;
}
/** Evasion posts its own roll message, with HIT/MISS against the card's latest Accuracy roll (tie = miss, natural 2/12). */
async function onEvasion(msg) {
  const ev = evader(); const actor = ev?.actor ?? null; const token = ev?.token ?? null;
  if (!actor) return ui.notifications.warn(game.user.isGM ? "Select the target's token, then click Evasion." : "You have no assigned character (User Configuration) to roll Evasion.");
  const attack=msg.getFlag(SYS,"attack");
  if(attack?.lockedTarget&&(sceneId()!==attack.lockedTarget.sceneId||token?.id!==attack.lockedTarget.id))return ui.notifications.warn("Only the locked opponent may roll Evasion against this attack.");
  let part = null;
  if (isMultiPart(actor)) {
    const prev = pickFor(evasionPartPicks(msg.id), { id: token?.id, actorId: actor.id });
    part = await pickEvasionPart(actor, prev); if (part == null) return;
  }
  const eva = evasionFor(actor, part);
  if (!eva) return ui.notifications.warn(`${actor.name}: no Evasion value.`);
  const accMsg = linkedFor(msg.id).lastAccuracy; const accDoc = accMsg && game.messages.get(accMsg.id);
  const visible = !!accDoc && accDoc.isContentVisible !== false;
  const out = await postCheckRoll(msg, "evasion", eva, {
    actor, who: part == null ? actor.name : `${actor.name} (${sbParts(actor)[part]?.name || "Part"})`,
    extra: { accMsgId: accMsg?.id ?? null, actorId: actor.id, tokenId: token?.id ?? null, part },
    outs: (roll) => { if (!visible) return []; const c = contest(accMsg.flag.roll, roll); return c ? [{ vs: `${accMsg.flag.who ?? "Accuracy"} ${accMsg.flag.roll.total}`, ...c }] : []; },
    note: () => (!accMsg ? "No Accuracy roll on this attack yet." : !visible ? "The Accuracy roll is hidden; the GM sees the result on it." : ""),
  });
  if (accDoc) ui.chat?.updateMessage?.(accDoc); // re-render the Accuracy message so it shows the new outcome
  return out;
}
/** Accuracy message: show HIT/MISS per linked Evasion roll (computed at render time, nothing is written). */
function annotateAccuracy(msg, root) {
  const f = rollFlag(msg); const box = root.querySelector(".sw25-acr-out"); if (!f || !box) return;
  const outs = accuracyOutcomes(f.roll, linkedFor(f.cardId).evasionsFor(msg.id));
  if (outs.length) box.innerHTML = outcomeLinesHTML(outs);
}
const sceneId=()=>canvas.scene?.id??null;
function lockTarget(actor, expectedId=null) {
  const targets=[...(game.user.targets??[])];
  const list=targets.length ? targets : resolveTargetTokens().filter(t=>t.actor?.id!==actor.id);
  const token=list.length===1?list[0]:null;
  if(!token?.actor || (expectedId&&token.id!==expectedId))return null;
  return {id:token.id,sceneId:sceneId(),name:token.document?.name??token.actor.name};
}
function dualAccuracy(state,penalty,phase,target) {
  const acc=check(state.acc.label,state.acc.mod+penalty,[...state.acc.parts,{label:"Dual Wielding",value:penalty}]);
  return {...state,acc,dualOffer:null,dualPhase:phase,dualTarget:target?.name??null};
}
async function onDualMode(msg){
  const f=msg.getFlag(SYS,"attack"),actor=game.actors.get(f.actorId);
  if(!msg.isOwner||!actor?.isOwner||!f.dual||f.dualActive||f.accRolled||linkedFor(msg.id).lastAccuracy||game.messages.contents.some(m=>m.getFlag?.(SYS,"dmgcard")?.cardId===msg.id))return ui.notifications.warn("Choose Dual Wielding before either attack is rolled.");
  const plan=dualWieldPlan(actor,f.itemId);
  if(!plan)return ui.notifications.warn("Both qualifying one-handed weapons must still be equipped.");
  const target=lockTarget(actor);
  if(!target)return ui.notifications.warn("Target exactly one opponent before choosing Dual Wielding.");
  const state=dualAccuracy(f.state,plan.penalty,"first",target);
  const next={...f,dual:plan,dualActive:true,lockedTarget:target,state};
  await msg.update({content:attackCardHTML(state),[`flags.${SYS}.attack`]:next});
}
async function onDualSecond(msg){
  const f=msg.getFlag(SYS,"attack"),actor=game.actors.get(f.actorId);
  if(!msg.isOwner||!actor?.isOwner||!f.dualActive||f.secondMessageId||f.state.dualPhase!=="first")return;
  if(game.messages.contents.some(m=>m.getFlag?.(SYS,"attack")?.dualParent===msg.id))return ui.notifications.warn("Second attack already posted.");
  const acc=linkedFor(msg.id).lastAccuracy;
  if(!acc)return ui.notifications.warn("Resolve the first Accuracy roll before the second attack.");
  const dmg=game.messages.contents.find(m=>m.getFlag?.(SYS,"dmgcard")?.cardId===msg.id);
  if(dmg?.getFlag(SYS,"dmgcard")?.chain?.pending)return ui.notifications.warn("Finish the first critical chain before the second attack.");
  if(!dmg&&acc.flag.roll.natural!==2){
    const evasions=linkedFor(msg.id).evasionsFor(acc.id);
    if(!evasions.length || evasions.some(e=>contest(acc.flag.roll,e.flag.roll)?.result==="hit"))return ui.notifications.warn("Finish resolving the first attack before the second one (Evasion and damage if hit).");
  }
  if(!dmg)await afterWeaponDamage(actor,actor.items.get(f.itemId),{consumeDeclarations:false}); // declarations already consumed at Accuracy
  const plan=dualWieldPlan(actor,f.itemId);
  if(!plan||plan.nextItemId!==f.dual.nextItemId)return ui.notifications.warn("The original second weapon must still be equipped.");
  let target=f.lockedTarget;
  if(plan.twin) {
    target=lockTarget(actor)??target; // optional change, retain original if no new single target
  }
  if(sceneId()!==target.sceneId||!canvas.tokens?.get?.(target.id))return ui.notifications.warn("The original opponent is not on this scene.");
  const w=await pcAttackData(actor,plan.nextItemId);if(!w)return;
  const state=dualAccuracy(w.state,plan.penalty,"second",target);
  const flag={resuse:w.resuse,damage:w.damage,itemId:w.itemId,actorId:actor.id,tokenId:f.tokenId,state,dualParent:msg.id,lockedTarget:target};
  const second=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:attackCardHTML(state),flags:{[SYS]:{attack:flag}}});
  await msg.update({content:attackCardHTML({...f.state,dualSecondPosted:true}),[`flags.${SYS}.attack.secondMessageId`]:second.id});
}
export async function onDamage(msg) {
  const f = msg.getFlag(SYS, "attack"); const actor = game.actors.get(f.actorId);
  if (!actor?.isOwner) return ui.notifications.warn("Only the attacker rolls damage.");
  let live=f.hiddenNpc?(actor.isOwner?npcAttackData(actor,f.partIndex):null):f;
  if(!f.accRolled&&actor.type==="character"&&f.itemId){const fresh=await pcAttackData(actor,f.itemId);if(fresh)live={...f,damage:fresh.damage};}
  if (!live?.damage) return ui.notifications.warn("This attack has no damage.");
  if (!msg.isOwner) return ui.notifications.warn("Only the attacker rolls damage.");
  // One damage result per posted attack, including an unfinished critical chain.
  const existing = game.messages.contents.find(m=>m.getFlag?.(SYS,"dmgcard")?.cardId===msg.id);
  if (existing) return ui.notifications.warn("Damage has already been rolled for this attack. Continue its existing damage card.");
  const damageMsg=await postDamageCard(actor, {...f,...live}, { cardId: msg.id });
  if (damageMsg&&f.itemId) await afterWeaponDamage(actor, actor.items.get(f.itemId) ?? null,{consumeDeclarations:!f.accRolled});
}

/** Render a resumable Power chain from its persisted snapshot and card metadata. */
function powerState(chain, {name,img,label,bonusParts=[],critParts=[]}, applied=false) {
  const r = summarizePowerChain(chain);
  const bonus = (Number(r.powMod) || 0) + (Number(r.halfPowMod) || 0);
  const breakdown = damageBreakdown({ rolls:r.powerRolls, bonusParts, bonus, powMod:r.powMod, halfPowMod:r.halfPowMod, power:r.power, crit:r.critThreshold, half:r.halfPow===1, fumble:r.fumble===1, criticalCount:r.rollCount });
  return {name,img,label, chain, applied, total:r.powerResult, fumble:r.fumble===1, breakdown, powerReferences:r.powerRolls, critParts,
    formula:`Power ${r.power} · crit ${r.critThreshold>=13?`${r.critThreshold} (none)`:`${r.critThreshold}+`} · ${r.fumble?"bonus not applied":`bonus ${bonus>=0?"+":""}${bonus}`}`};
}
async function rollPowerState(formula,pt,meta) {
  const {chain,roll}=await startPowerChain(formula,pt,{powerRollParts:meta.powerRollParts??[],criticalRayParts:meta.criticalRayParts??[]});
  return {state:powerState(chain,meta),rolls:[roll],chain,meta};
}
async function onChainNext(msg, expectedStep) {
  if (!msg.isOwner || msg.isContentVisible===false) return ui.notifications.warn("Only the owner of this roll can continue it.");
  const f=msg.getFlag(SYS,"dmgcard");
  if (!f?.chain?.pending || f.chain.rolls.length!==expectedStep || f.applied || f.applying) return;
  const actor=f.actorId ? game.actors.get(f.actorId) : null;
  // Chat-card author/GM permission is required; keep actor ownership check for real actor damage.
  if (f.actorId && !actor?.isOwner) return ui.notifications.warn("Only the attacker can continue this damage roll.");
  const {chain,roll}=await continuePowerChain(f.chain);
  const state=powerState(chain,f.meta);
  const next={...f,chain,total:state.total,fumble:state.fumble};
  // Persist the next state first. The initiating client cannot evaluate a second step twice.
  await msg.update({content:damageCardHTML(state),[`flags.${SYS}.dmgcard`]:next});
  const step=chain.rolls.at(-1);
  // Separate real roll message provides the core dice sound and Dice So Nice animation for this
  // step only; inherit visibility from the initiating roll, not the client's current roll mode.
  const data={speaker:msg.speaker, content:`<div class="sw25-ac"><b>${esc(state.name)} · Critical follow-up ${chain.rolls.length-1}</b><small> — ${step.critical?"CRITICAL! ":""}+${step.value} table damage</small></div>`, rolls:[roll], sound:globalThis.CONFIG?.sounds?.dice??"sounds/dice.wav",whisper:[...(msg.whisper??[])],blind:!!msg.blind,flags:{[SYS]:{powerChainStep:{cardId:msg.id,index:chain.rolls.length-1}}}};
  await ChatMessage.create(data);
}

/** Native /rp (and /r p10 ...) chat command: post the same damage card (with Apply panel) as a real roll message. */
export async function postPowerCommand(p, chatData = {}) {
  const speaker = chatData.speaker ?? ChatMessage.getSpeaker();
  const actor = ChatMessage.getSpeakerActor?.(speaker) ?? null;
  const { state, rolls, chain, meta } = await rollPowerState("2d6", powerTableFor(p.formula), {
    name: p.comment || actor?.name || speaker.alias || game.user.name, img: actor?.img ?? null,
    label: p.text, bonusParts: [{ label: "Bonus", value: p.formula.bonus }],
  });
  if (p.comment && actor) state.name = meta.name = `${actor.name}: ${p.comment}`;
  const data = { speaker, content: damageCardHTML(state), rolls, flags: { [SYS]: { dmgcard: { actorId: actor?.id ?? null, total: state.total, fumble: state.fumble, kind: "physical", pool: "hp", command: p.text, chain, meta } } } };
  return ChatMessage.create(rollMessageData(data, p.mode ? { mode: p.mode } : undefined));
}

const lethalAttack=f=>(f?.damage?.powerRollParts??[]).some(p=>/lethal strike i\b/i.test(p.label));
async function lethalTarget(f,cardId,actor) {
  if(f.lockedTarget||!lethalAttack(f))return f.lockedTarget??null;
  const linked=linkedFor(cardId), acc=linked.lastAccuracy;
  let tokens=[];
  if(acc)tokens=[...new Set(linked.evasionsFor(acc.id).filter(e=>contest(acc.flag.roll,e.flag.roll)?.result==="hit").map(e=>e.flag.tokenId).filter(Boolean))].map(id=>canvas.tokens?.get?.(id)).filter(Boolean);
  if(!tokens.length)tokens=[...(game.user.targets??[])].filter(t=>t.actor);
  if(!tokens.length)tokens=resolveTargetTokens().filter(t=>t.actor&&t.actor.id!==actor.id);
  if(!tokens.length)return null;
  // Lethal Strike I applies to only one randomly selected hit target, before damage.
  const choice=tokens.length>1?await new Roll(`1d${tokens.length}`).evaluate():null;
  const t=tokens[choice?Math.max(0,Math.min(tokens.length-1,Number(choice.total)-1)):0];
  if(choice)await ChatMessage.create(rollMessageData({speaker:ChatMessage.getSpeaker({actor}),rolls:[choice],content:`<p><b>Lethal Strike I:</b> randomly selected ${esc(t.document?.name??t.actor.name)}. Roll ordinary damage separately for the other hit targets.</p>`}));
  return {id:t.id,sceneId:sceneId(),name:t.document?.name??t.actor.name};
}
/** Critical Ray rank effects are live one-use effects, not declarations frozen in an attack card.
 * Re-read only that modifier when the first damage roll happens. The remaining declared
 * modifiers stay snapshotted as before. Do not remove native user-authored/manual modifiers.
 */
function refreshCriticalRay(actor,f) {
  const d=f.damage, item=f.itemId&&actor.items.get(f.itemId);
  if(!item||d.type!=="power"||(d.kind??weaponDamageKind(item.system))!=="physical")return {d,effects:[]};
  const live=item.system._battle??pcWeaponBattle(item.system,actor.system);
  const pt=[...d.pt];pt[PTI.CRITICALRAY]=live.pt[PTI.CRITICALRAY];
  const effects=Array.from(actor.effects??[]).filter(e=>!e.disabled&&!e.isSuppressed&&e.duration?.expired!==true&&e.flags?.[SYS]?.techniqueEffect?.slug==="critical-ray"&&((globalThis.sw25EffectChanges?.(e)??e.system?.changes??e.changes??[]).some(c=>c.key==="system.cr"&&Number(c.value)>0)));
  return {d:{...d,pt,criticalRayParts:live.criticalRayParts??[]},effects:Number(pt[PTI.CRITICALRAY])>0?effects:[]};
}
/** Roll damage (power table for weapons, dice for stat blocks) and post a NEW damage card. */
export async function postDamageCard(actor, f, { cardId = null } = {}) {
  const {d,effects:rayEffects}=refreshCriticalRay(actor,f); let state, rolls = [], chain=null,meta=null;
  const lockedTarget=await lethalTarget(f,cardId,actor);
  if (d.type === "power") {
    ({ state, rolls,chain,meta } = await rollPowerState(d.formula, d.pt, { name: f.state.name, img: f.state.img, label: d.label, bonusParts: d.bonusParts, critParts: d.critParts,powerRollParts:d.powerRollParts,criticalRayParts:d.criticalRayParts }));
  } else {
    const r = await new Roll(d.formula).evaluate();
    const dice = diceOf(r); const bonus = r.total - dice.reduce((a, x) => a + x, 0);
    const breakdown = damageBreakdown({ rolls: [{ dice, natural: dice.reduce((a, x) => a + x, 0), value: dice.reduce((a, x) => a + x, 0) }], bonusParts: [{ label: "Damage bonus", value: bonus }], bonus, rollLabel: "Damage dice" });
    state = { name: f.state.name, img: f.state.img, total: r.total, label: d.text, formula: d.formula, breakdown, fumble: false };
    rolls = [r];
  }
  const npcDice=d.type==="dice"&&actor.type!=="character"&&actor.isOwner, showResult=npcDice&&publicMode();
  const msg = await ChatMessage.create(rollMessageData({ speaker: ChatMessage.getSpeaker({ actor }), content: damageCardHTML(state), rolls, flags: { [SYS]: { dmgcard: { actorId: actor.id, total: state.total, fumble: state.fumble, kind: d.kind??"physical", pool: "hp", cardId, lockedTarget, singleTarget:lethalAttack(f), partPicks: evasionPartPicks(cardId), ...(chain ? {chain,meta} : {}) } } } },showResult?{mode:"gmroll"}:undefined));
  if(showResult)await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="sw25-ac"><b>${esc(state.name)} · Damage</b><p class="sw25-ac-total big">${esc(state.total)}</p></div>`,whisper:[]});
  if(rayEffects.length&&actor.isOwner) {
    try { await actor.deleteEmbeddedDocuments("ActiveEffect",rayEffects.map(e=>e.id)); }
    catch(err){ui.notifications.warn("Critical Ray was used. Remove its effect manually before the next damage roll.");console.error(err);}
  }
  if (f.itemId) await annotateAttackCard(actor, msg?.id, "damage", actor.items.get(f.itemId) ?? null);
  return msg;
}

/* ---------- damage card Apply panel (client-side state per message) ---------- */
const UI = new Map(); // messageId -> { kind, pool, mults }
const uiFor = (msg) => { const f = msg.getFlag(SYS, "dmgcard") ?? {}; if (!UI.has(msg.id)) UI.set(msg.id, { kind: f.kind ?? "physical", pool: f.pool ?? "hp", mults: {}, parts: {} }); return UI.get(msg.id); };
/** Chosen parts for one Apply row: this client's pick ("all" or an index), else the part that rolled Evasion, else core / first alive. null for PCs and single-part blocks. */
function rowChoice(msg, st, r) {
  if (!isMultiPart(r.actor)) return null;
  const parts = sbParts(r.actor); const f = msg.getFlag(SYS, "dmgcard") ?? {};
  const picks = { ...(f.partPicks ?? {}), ...evasionPartPicks(f.cardId) }; // Evasion rolled after the damage card counts too
  const raw = st.parts?.[r.id] ?? pickFor(picks, { id: r.id, actorId: r.actor.id });
  if (raw === ALL_PARTS || raw === "all") return ALL_PARTS;
  if (Array.isArray(raw)) return raw;
  return clampPart(parts, raw);
}
function rowPartIds(msg, st, r) {
  const choice = rowChoice(msg, st, r);
  if (choice == null) return [null];
  return partsFromChoice(sbParts(r.actor), choice);
}
const allLabel = () => (game.i18n?.has?.("SW25.Card.AllParts") ? game.i18n.localize("SW25.Card.AllParts") : "All parts");
/** Live selected (or targeted) tokens, else the user's assigned character. */
export function applyTargets(msg=null) {
  const locked=msg?.getFlag?.(SYS,"dmgcard")?.lockedTarget;
  if(locked&&sceneId()!==locked.sceneId)return [];
  const toks = (locked?[canvas.tokens?.get?.(locked.id)].filter(Boolean):resolveTargetTokens()).filter((t) => t.actor);
  if (toks.length) return toks.map((t) => ({ id: t.id, token: t, actor: t.actor, name: t.document?.name ?? t.actor.name, img: t.document?.texture?.src ?? t.actor.img }));
  if(locked)return [];
  const c = game.user.character; if (!c) return [];
  const t = c.getActiveTokens?.()[0];
  return [{ id: t?.id ?? `actor-${c.id}`, token: t ?? null, actor: c, name: c.name, img: c.img }];
}
function fillPanel(msg, panel) {
  const f = msg.getFlag(SYS, "dmgcard"); if (!f || f.chain?.pending || f.applied || f.applying) return;
  const st = uiFor(msg);
  const rows = applyTargets(msg).map((r) => {
    const choice = rowChoice(msg, st, r);
    const ids = rowPartIds(msg, st, r);
    const hits = ids.map((i) => { const defense = targetDefense(r.actor, i); return { i, defense, weak: weakBonus(r.actor, f.total, defense) }; });
    const defense = hits[0]?.defense ?? targetDefense(r.actor, null);
    return { ...r, defense, weak: hits[0]?.weak ?? weakBonus(r.actor, f.total, defense), parts: choice == null ? null : sbParts(r.actor), part: choice, hits, showHp: canSeePartHp(game.user, r.actor), allLabel: allLabel() };
  });
  panel.innerHTML = applyPanelHTML(f.total, rows, { kind: st.kind, pool: st.pool, mults: st.mults, allLabel: allLabel() });
}
async function onApply(msg) {
  const f = msg.getFlag(SYS, "dmgcard"); if (!f || f.fumble || f.chain?.pending || f.applied || f.applying) return; const st = uiFor(msg);
  const rows = applyTargets(msg); if (!rows.length) return ui.notifications.warn("Select tokens on the map first.");
  if(f.singleTarget&&rows.length!==1)return ui.notifications.warn("Lethal Strike applies to only one target. Select the designated target before applying.");
  if (f.chain) {
    if (!msg.isOwner || msg.isContentVisible===false) return ui.notifications.warn("Only the owner of this damage card may apply the chain.");
    if (rows.some(r=>!r.actor.isOwner) && !gmOnline()) return ui.notifications.warn("No GM is connected to apply damage to tokens you don't own.");
    // Mark before side effects. If apply throws after some targets changed, don't let a retry
    // silently duplicate damage; a GM can adjudicate the partially applied card manually.
    await msg.update({[`flags.${SYS}.dmgcard.applying`]:true});
  }
  const remote = []; const results = []; const actors = [];
  for (const r of rows) {
    const ids = rowPartIds(msg, st, r);
    const mine = [];
    for (const part of ids) {
      const defense = targetDefense(r.actor, part);
      const a = applyRow(f.total, defense, { kind: st.kind, mult: st.mults[r.id] ?? 1, weak: weakBonus(r.actor, f.total, defense)[st.kind] ?? 0 });
      if (!a.final) continue;
      if (r.actor.isOwner) mine.push({ part, amount: a.final, heal: a.heal, pool: st.pool });
      else remote.push({ tokenId: r.token?.id ?? null, actorId: r.actor.id, amount: a.final, pool: st.pool, heal: a.heal, part, parts: [part] });
    }
    if (mine.length) {
      const out = await applyHitsToActor(r.actor, mine, { pool: st.pool });
      results.push(...out.results); actors.push(r.actor);
    }
  }
  if (results.length) await postApplyResults(results.every((x) => /healed/.test(x.publicLine)) ? "heal" : st.kind, results, actors);
  if (remote.length) {
    if (!gmOnline()) ui.notifications.warn("No GM is connected to apply damage to tokens you don't own.");
    else game.socket.emit(SOCKET, { method: "applyFinal", list: remote });
  }
  if (f.chain) await msg.update({content:damageCardHTML(powerState(f.chain,f.meta,remote.length?"submitted":true)),[`flags.${SYS}.dmgcard.applied`]:true,[`flags.${SYS}.dmgcard.applying`]:false});
}

function bindAttack(msg, root) {
  root.querySelectorAll(".sw25-ac-btn[data-ac]").forEach((b) => b.addEventListener("click", async (ev) => {
    ev.preventDefault(); const key=`attack:${msg.id}:${b.dataset.ac}`; if(inFlight.has(key))return; inFlight.add(key); b.disabled = true;
    try { const a = b.dataset.ac; await (a === "accuracy" ? onAccuracy(msg) : a === "evasion" ? onEvasion(msg) : a === "dual" ? onDualMode(msg) : a === "dual-second" ? onDualSecond(msg) : onDamage(msg)); }
    catch (err) { console.error("sw25-ce | attack card", err); ui.notifications.error(`SW2.5: ${err.message}`); }
    finally { inFlight.delete(key); b.disabled = false; }
  }));
}
function bindDamage(msg, root) {
  const f=msg.getFlag(SYS,"dmgcard");
  const again=root.querySelector(".sw25-chain-next");
  if (again) {
    again.disabled=!msg.isOwner||msg.isContentVisible===false;
    again.addEventListener("click", async ev=>{
      ev.preventDefault();const key=`chain:${msg.id}`;if(inFlight.has(key))return;
      inFlight.add(key);again.disabled=true;
      try { await onChainNext(msg,Number(again.dataset.chainStep)); }
      catch(err){ console.error("sw25-ce | critical chain",err);ui.notifications.error(`SW2.5: ${err.message}`); }
      finally {inFlight.delete(key);again.disabled=false;}
    });
  }
  const panel = root.querySelector(".sw25-dc-panel");
  if(panel&&f?.applying){panel.textContent="Application pending. Check target HP before any manual retry.";return;}
  if (!panel || f?.chain?.pending || f?.applied) return;
  fillPanel(msg, panel);
  panel.addEventListener("click", async (ev) => {
    const m = ev.target.closest(".sw25-dc-m"); const go = ev.target.closest(".sw25-dc-go");
    if (m) { ev.preventDefault(); const v = Number(m.dataset.m); if (validMult(v)) { uiFor(msg).mults[m.dataset.id] = v; fillPanel(msg, panel); } }
    if (go) { ev.preventDefault(); const key=`apply:${msg.id}`;if(inFlight.has(key))return;inFlight.add(key);go.disabled = true; try { await onApply(msg); } catch (err) { console.error("sw25-ce | apply", err); ui.notifications.error(`SW2.5: apply failed: ${err.message}. Check targets before retrying.`); } finally { inFlight.delete(key);go.disabled = false; } }
  });
  panel.addEventListener("change", (ev) => {
    const i = ev.target;
    if (i.classList?.contains("sw25-dc-part")) { const raw = i.value; const v = raw === ALL_PARTS ? ALL_PARTS : Number(raw); if (v === ALL_PARTS || Number.isInteger(v)) { uiFor(msg).parts[i.dataset.id] = v; fillPanel(msg, panel); } return; }
    if (i.name !== "kind" && i.name !== "pool") return;
    uiFor(msg)[i.name] = i.value; fillPanel(msg, panel);
  });
}
function refreshPanels() {
  document.querySelectorAll(".sw25-dc-panel").forEach((p) => {
    const id = p.closest("[data-message-id]")?.dataset.messageId; const msg = id && game.messages.get(id);
    if (msg) fillPanel(msg, p);
  });
}

export function registerAttackFlow() {
  Hooks.on("renderChatMessageHTML", (msg, el) => {
    const root = el?.[0] ?? el; if (!root?.querySelector) return;
    if (msg.getFlag?.(SYS, "attack") && root.querySelector("[data-sw25-ac]")) bindAttack(msg, root);
    if (msg.getFlag?.(SYS, "dmgcard")) bindDamage(msg, root);
    if (rollFlag(msg)?.kind === "accuracy") annotateAccuracy(msg, root);
  });
  let t = null; const later = () => { clearTimeout(t); t = setTimeout(refreshPanels, 60); };
  Hooks.on("controlToken", later); Hooks.on("targetToken", later); Hooks.on("updateActor", later);
  // Native power-roll command: /rp k10@9+3, /r p10 +3 ... (plain /r 2d6 is not touched). Returning false stops core.
  Hooks.on("chatMessage", (_log, message, chatData) => {
    const p = parsePowerCommand(message); if (!p) return;
    if (p.error) { ui.notifications.warn(`SW2.5: ${p.error}`); return false; }
    postPowerCommand(p, chatData).catch((err) => { console.error("sw25-ce | power roll", err); ui.notifications.error(`SW2.5: power roll failed: ${err.message}`); });
    return false;
  });
}
