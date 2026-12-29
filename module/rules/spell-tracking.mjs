/** Presentation-only tracking for spells with a real ongoing duration. Keep
 * object/terrain spells and deferred ammunition manual, never invent modifiers. */
const clean=v=>String(v??"").trim().replace(/\s+/g," ");
/** Parse an exact duration or return an explicit manual-duration marker. The
 * original duration always remains visible for special conditions. */
export function spellDuration(raw){
  const text=clean(raw);
  if(!text||/^(?:[-—–]|none|n\/?a|instant(?:aneous|ly)?|immediate(?:ly)?|0\s*(?:seconds?|rounds?))\.?$/i.test(text))return null;
  // Multiple, variable, conditional durations must not get an invented timer.
  const simple=text.match(/^(\d+(?:\.\d+)?)\s*(rounds?|seconds?|minutes?|hours?|days?)(?:\s*\((\d+)\s*rounds?\))?\.?$/i);
  if(simple){
    const n=Number(simple[1]),unit=simple[2].toLowerCase(),factor=unit.startsWith("round")?10:unit.startsWith("second")?1:unit.startsWith("minute")?60:unit.startsWith("hour")?3600:86400;
    const seconds=n*factor;
    if(!Number.isFinite(seconds)||seconds<=0)return null;
    if(simple[3]&&Number(simple[3])*10!==seconds)return {text,timing:{},manual:true};
    const timing=seconds<=3600&&Number.isInteger(seconds/10)?{units:"rounds",value:seconds/10,expiry:"turnStart"}:{units:"seconds",value:seconds};
    return {text,timing,manual:false};
  }
  // Known non-instant, nonnumeric or mixed durations are tracked until the
  // GM removes them. Unknown/instant/blank values remain untracked.
  if(/\b(?:permanent|until|while|sustain(?:ed)?|continuous|special|varies|variable|rounds?|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/i.test(text)&&!/\binstant(?:aneous|ly)?\b/i.test(text))return {text,timing:{},manual:true};
  return null;
}
export function actorSpellTarget(info={}){
  const t=clean(info.target);
  return /\b(?:caster|self|characters?|creatures?|persons?|people|allies|enemies|enemy|individuals?)\b/i.test(t);
}
export function spellTrackingMarker(info={}){
  if(info.status||info.embeddedEffects||info.deferredBullet||info.resolution&&info.resolution.mode!=="track"||!actorSpellTarget(info)&&!info.resolution?.areaTrack)return null;
  const duration=spellDuration(info.resolution?.trackDuration??info.duration);
  if(!duration)return null;
  return {label:clean(info.name)||"Spell effect",duration:duration.timing,durationText:duration.text,manualDuration:duration.manual};
}
/** No forceShow: preserve module-level hostile-token visibility, hidden
 * settings, textures and user-authored per-effect ring styles. */
export function spellRingFlags(existing={}, {enabled=false,label="",gmOnly=false}={}){
  if(!enabled&&!gmOnly)return existing;
  const flags={...existing};
  if(label&&!flags.label)flags.label=label;
  if(gmOnly)flags.gmOnly=true;
  return flags;
}
export function embeddedSpellDuration(template,info,outcome){
  if(outcome==="temporary")return {units:"rounds",value:1,expiry:"turnStart"};
  const d=template?.duration??{};
  // Respect explicitly authored native or legacy timing, including a custom
  // expiry event. Only a blank/default template inherits the spell's duration.
  if(d.expiry||d.value!=null||d.rounds!=null||d.seconds!=null||d.turns!=null)return d;
  return spellDuration(info?.duration)?.timing??d;
}
