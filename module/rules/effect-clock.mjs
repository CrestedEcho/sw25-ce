/**
 * Foundry v14 stores duration configuration and starting position separately:
 * duration = {units,value,expiry,expired}; start = {time,combat,combatant,initiative,round,turn}.
 * Do not copy a template's start (often null), or send v13 duration.start* fields
 * on an update. The v14 create hook sets a start, but a refresh does not.
 */
const finite = v => v != null && v !== "" && Number.isFinite(Number(v));
const positive = v => finite(v) && Number(v) > 0;
const active = c => !!c?.id && c.started !== false && Number(c.round) > 0;
const numOrNull = v => finite(v) ? Number(v) : null;
const TIME_FACTORS = {seconds:1,minutes:60,hours:3600,days:86400};
const COMBAT_UNITS = new Set(["rounds","turns"]);

/** Normalize imported legacy templates, but always write the native v14 schema. */
export function nativeEffectTiming(raw={}, combat=null, worldTime=0) {
  raw=raw??{};
  const inCombat=active(combat);
  const c=inCombat?(combat.combatant??combat.turns?.[combat.turn]):null;
  let units=raw.units, value=raw.value;
  if(!units){
    if(positive(raw.rounds)&&(inCombat||!positive(raw.seconds))){units="rounds";value=Number(raw.rounds);}
    else if(positive(raw.seconds)){units="seconds";value=Number(raw.seconds);}
    else if(positive(raw.turns)){units="turns";value=Number(raw.turns);}
    else {units="seconds";value=null;}
  }
  value=numOrNull(value);
  if(!inCombat&&units==="rounds"&&value!=null){units="seconds";value*=10;}
  // Leave native turn-specific and calendar-specific units to Foundry. A null
  // value can still have a native expiry event (e.g. combat end).
  const expiry=raw.expiry??null;
  const duration={units,value,expiry,expired:false};
  const start=value==null&&!expiry?null:{
    time:numOrNull(worldTime)??0,
    combat:inCombat?combat.id:null,
    combatant:inCombat?(c?.id??combat.current?.combatantId??null):null,
    initiative:inCombat?numOrNull(c?.initiative??combat.current?.initiative):null,
    round:inCombat?numOrNull(combat.round):null,
    turn:inCombat?numOrNull(combat.turn):null
  };
  return {duration,start};
}

/** Read timing from the v14 raw source without triggering deprecated getters.
 * Legacy document-shaped test fixtures and imported v13 data remain readable. */
export function readEffectClock(effect) {
  const raw=effect?._source??effect??{},d=raw.duration??{};
  if(!d.units)return d;
  const s=raw.start??{},v=numOrNull(d.value),rounds=d.units==="rounds"?v:null;
  // Foundry's prepared duration can express calendar-specific units in seconds.
  const factor=TIME_FACTORS[d.units];
  const seconds=v==null||COMBAT_UNITS.has(d.units)?null:
    factor?factor*v:(numOrNull(effect?.duration?.seconds));
  return {rounds,turns:d.units==="turns"?v:null,seconds,
    combat:COMBAT_UNITS.has(d.units)?s.combat:null,startRound:s.round,
    startTurn:s.turn,startTime:s.time,expiry:d.expiry,expired:d.expired,native:true};
}
