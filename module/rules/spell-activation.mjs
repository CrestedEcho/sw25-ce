/** Spell activation timing. Core Rulebook I pp. 174–175: Minor Action and
 * Combat Preparation casts require no Spellcasting check (Success Value 0).
 * A spell usable as a Minor Action may instead be cast as a Major Action.
 * The imported content already includes timing in flags.sw25-ce.data.castingTime.
 * Explicit sheet text (for homebrew) overrides it without rewriting the item.
 */
const clean = x => String(x ?? "").trim().replace(/\s+/g, " ");
const shown = x => { const t=clean(x); return /^(-|—|–|none|n\/a)$/i.test(t) ? "" : t; };
const major = { id:"major", label:"Major Action", check:true };
const minor = { id:"minor", label:"Minor Action", check:false };
const prep = { id:"preparation", label:"Combat Preparation", check:false };
const special = label => ({id:"special", label, check:true, review:true});
const specialAuto = label => ({id:"special-auto", label:`${label} (GM: no check)`, check:false, review:true});

export function spellActivation(item = {}) {
  const s=item.system??{}, data=item.flags?.["sw25-ce"]?.data??{};
  const explicit=shown(s.castingTime);
  const imported=shown(data.castingTime);
  // Native checkbox flags predate imported content. If set, they are an
  // intentional choice; false defaults must NOT hide imported minor timing.
  // A typed timing overrides both paths, including an imported Minor Action.
  const native=!explicit&&(s.aux||s.prep);
  const raw=explicit||(native?"":imported);
  const preparation=clean(s.preparationTime)?shown(s.preparationTime):shown(data.preparationTime);
  let modes=[], label="", review=false;
  if(native) {
    if(s.aux)modes.push(minor);
    if(s.prep)modes.push(prep);
    modes.push(major);
    label=modes.map(x=>x.label).join(" / ");
  } else if(/^\d*\s*minor action\b/i.test(raw) && !/\b(major|varies)\b/i.test(raw)) {
    modes=[minor,major]; label=minor.label;
  } else if(/^combat prep(?:aration)?(?: phase)?(?: only)?$/i.test(raw)) {
    modes=/\bonly\b/i.test(raw)?[prep]:[prep,major]; label=prep.label;
  } else if(/^monster knowledge check phase only$/i.test(raw)) {
    // This timing is an explicit narrower Combat Preparation phase.
    modes=[{...prep,label:"Monster Knowledge phase"}]; label=modes[0].label;
  } else if(/^\d*\s*major action\b/i.test(raw)) {
    modes=[{...major,label:raw.replace(/^1\s+/,"")}]; label=modes[0].label;
  } else if(/^\d+\s*(seconds?|minutes?|hours?|days?|rounds?)\b/i.test(raw)) {
    // Longer casts still require the normal casting check, and the user/GM
    // records the time manually; do not advance the world clock automatically.
    label=raw; modes=[{id:"ritual",label,check:true}];
  } else if(/^automatic$/i.test(raw)) {
    label="Automatic"; modes=[{id:"automatic",label,check:false}];
  } else if(raw) {
    // Bespoke timings must not silently become Minor Actions. Keep the check
    // unless the GM explicitly chooses otherwise for that cast.
    label=raw; modes=[special(raw),specialAuto(raw)]; review=true;
  } else {
    label=major.label; modes=[major];
  }
  // Explicit item-level setting, never inferred from usedice: false
  // (the importer sets that flag even for Major Action spells).
  const checkOverride=["required","automatic"].includes(s.castingCheck)?s.castingCheck:null;
  if(checkOverride) {
    modes=modes.filter(m=>m.id!=="special-auto").map(m=>({...m,check:checkOverride==="required"}));
  }
  return {label, modes, checkOverride, defaultId:modes[0].id, preparation, review, source:explicit?"manual":native?"native":imported?"imported":"default"};
}

export function selectedSpellActivation(activation, choice) {
  const modes=activation?.modes??[major];
  return modes.find(x=>x.id===choice)??modes[0]??major;
}

/** The injected roller is never invoked for no-check activations. The return
 * includes a Success Value of zero, not a fictitious 2d6 roll/fumble. */
export async function resolveSpellCheck(mode, checkBase, roll) {
  const cb=Number(checkBase)||0;
  if(mode?.check===false) return {
    roll:null,
    cast:{total:0,fumble:false,automatic:true,formula:"No Spellcasting check",note:"Success Value 0; respect normal resistance and eligibility."}
  };
  const result=await roll(`2d6 + ${cb}`);
  const d=result.dice?.[0]?.total??null;
  return {roll:result,cast:{total:result.total,fumble:d===2,formula:`2d6 (${d??"?"}) + Magic Power ${cb}`,note:d===12?"Natural 12: automatic success":d===2?"Natural 2: automatic failure":""}};
}

/** Magitech bullet spells prepare ammunition; damage or effects happen on
 * the later attack rather than when the spell is activated (CR I p.178). */
export function deferredBulletEffect(item = {}) {
  const s=item.system??{}, d=item.flags?.["sw25-ce"]?.data??{};
  const school=(shown(s.type)||shown(d.school)).toLowerCase(), target=shown(s.target)||shown(d.target);
  return school==="magitech" && /^\d+\s+bullets?$/i.test(target);
}

/** A readable activation badge for feats and the native abilities. The type
 * fallback is limited to the system's recognized combat-feat categories; never
 * classify unfamiliar racial/class features based on their name or prose. */
export function nativeActivationLabel(item={}) {
  const s=item.system??{}, feat=item.type==="combatability";
  return [s.constant||(feat&&s.type==="allways")?"Passive":null,
    s.main||(feat&&s.type==="mainop")?"Major Action":null,
    s.aux?"Minor Action":null,
    s.prep?"Combat Preparation":null,
    s.decla||(feat&&s.type==="declaration")?"Declared":null].filter(Boolean).join(" / ")||"Timing unspecified";
}

/** Audited item-specific Spellcasting modifier, separate from damage Magic Power. */
export function spellCastingBonus(item={}) {
  const f=item.flags?.["sw25-ce"];
  const value=Number(f?.effectAudit?.castingCheckBonus);
  if(!Number.isFinite(value)||!value)return [];
  return [{label:item.name+" — casting modifier",value}];
}
