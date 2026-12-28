/** Encounter-scoped optional NPC initiative. Fixed values are RAW; rolled mode
 * is an explicit GM house rule. Character initiative and side comparison stay
 * in the existing character/side flow. */
const SYS="sw25-ce";
export const isNpcInitiativeActor=a=>a?.type==="npc"||a?.type==="monster";
export const rolledNpcInitiative=combat=>combat?.flags?.[SYS]?.rollNpcInitiative===true;
export function npcFixedInitiative(actor) {
  const s=actor?.system??{};
  // Prepared stat-block value includes a locked override; old actors can use
  // preemptive, or the existing numeric initiative formula.
  for(const v of [s.sbView?.initiative,s.sb?.initiative,s.preemptive,s.initiativeFormula]) {
    if(v==null||v===""||typeof v==="boolean")continue;
    const n=Number(v);
    if(Number.isFinite(n)&&n>0)return n;
  }
  return null;
}
export function npcInitiativePlan(actor,combat) {
  if(!isNpcInitiativeActor(actor))return {formula:actor?.system?.initiativeFormula,mode:null,fixed:null};
  const fixed=npcFixedInitiative(actor);
  if(fixed!==null&&rolledNpcInitiative(combat)) {
    const bonus=fixed-7;
    return {formula:bonus===0?"2d6":`2d6${bonus>=0?"+":"-"}${Math.abs(bonus)}`,mode:"rolled",fixed};
  }
  return {formula:fixed!==null?String(fixed):"0",mode:"fixed",fixed};
}
/** Decide if an enemy needs a fresh initiative result in the side-roll path.
 * Rolled preference replaces old fixed/unmarked values on the next roll.
 * Existing manual fixed values are preserved in default mode. */
export function npcInitiativeNeedsRoll(combatant,combat) {
  const plan=npcInitiativePlan(combatant?.actor,combat);
  if(plan.mode===null||plan.fixed===null)return false;
  const old=combatant?.flags?.[SYS]?.npcInitMode;
  const have=combatant.initiative!==null&&combatant.initiative!==undefined;
  if(plan.mode==="rolled")return !have||old!=="rolled";
  return old==="rolled";
}
export async function setRolledNpcInitiative(combat,enabled,user=globalThis.game?.user) {
  if(!combat||!user?.isGM||combat.flags?.[SYS]?.initiative?.locked)return false;
  await combat.setFlag(SYS,"rollNpcInitiative",enabled===true);
  return true;
}

/** Actual side-lock preflight: roll through Foundry combat document, using
 * only enemies whose NPC results are absent or from a different mode. */
export async function refreshNpcEnemyInitiative(combat,isEnemy) {
  const ids=[];
  for(const c of combat.combatants??[])if(isEnemy(c)&&npcInitiativeNeedsRoll(c,combat))ids.push(c.id);
  if(ids.length)await combat.rollInitiative(ids);
  return ids;
}
/** Actual core combat roll preparation, injected only for unit tests. */
export async function evaluateCombatantInitiative(combatant,combat,RollClass=globalThis.Roll) {
  const actor=combatant?.actor;
  if(!actor)return null;
  const plan=npcInitiativePlan(actor,combat);
  const roll=await new RollClass(plan.formula,actor.getRollData()).evaluate();
  const dice=(roll?.dice??[]).flatMap(d=>(d.results??[]).filter(r=>r.active!==false).map(r=>Number(r.result)));
  return {roll,plan,update:{_id:combatant.id,initiative:roll.total,[`flags.${SYS}.initDice`]:dice,
    ...(plan.mode?{[`flags.${SYS}.npcInitMode`]:plan.mode}:{})}};
}
