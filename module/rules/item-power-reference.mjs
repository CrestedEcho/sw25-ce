import {spellResolution} from "./spell-resolution.mjs";
/** Read-only Power Table links for posted item cards.
 *
 * A native item starts with power=0 even when it has no Power roll. Never
 * infer a rating from that default, a description, "Magic Power", a check
 * formula or a name. Use enabled native Power mechanics, weapon ratings,
 * explicit structured content, and validated canonical technique metadata.
 * The buttons are reference/RAW table rolls, not activation, MP payment or
 * an Apply Results operation.
 */
import { powerRollRow } from "./power-lookup.mjs";
import { powerButtonHTML, powerRollButtonHTML, powerSearchButtonHTML } from "./power-table-ui.mjs";
import { descriptionFor, isTechnique } from "./techniques.mjs";

const SYS = "sw25-ce";
const validRate = v => (typeof v === "number" || typeof v === "string" && /^\d+$/.test(v.trim()))
  && Number.isInteger(Number(v)) && Number(v)>=0 && Number(v)<=100;
const rateOf = v => typeof v==="object"&&v!==null ? rateOf(v.rate??v.value??v.power) : v;
const ownRow = x => Array.isArray(x)&&x.length===10&&x.every(v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))) ? x.map(Number) : null;
const legacyRows = s => Array.from({length:10},(_,i)=>s?.[`pt${i+3}`]??null);
const labelRank = rank => String(rank).slice(0,1).toUpperCase()+String(rank).slice(1);
const currentJournal=()=>globalThis.game?.sw25?.referencePowerTable??null;
const enabled = v => v===true||v==="true";

/** Pure snapshot of each verified rate and the exact effective reference row.
 * Item/legacy row overrides and actor Power modifiers are resolved exactly as
 * the existing roller resolves them. Multiple deity ranks / weapon modes have
 * independent labels rather than picking an arbitrary default.
 */
export function itemPowerReferences(item={}, {journal=currentJournal()}={}){
  const s=item.system??{}, data=item.flags?.[SYS]?.data??{};
  const result=[];
  const add=(candidate,{row=null,label=null,prepared=false}={})=>{
    const r=rateOf(candidate);
    if(!validRate(r))return;
    const rate=Number(r);
    const pt=prepared&&Array.isArray(s.powertable)?[...s.powertable]:Array(21).fill(null);
    while(pt.length<21)pt.push(null);
    pt[0]=rate;
    const table=ownRow(row)??ownRow(candidate?.table)??ownRow(candidate?.powerTable);
    if(table)for(let i=0;i<10;i++)pt[i+3]=table[i];
    else if(prepared)for(let i=0;i<10;i++)if(!Array.isArray(s.powertable)||s.powertable.length<13)pt[i+3]=legacyRows(s)[i];
    // A deity-rank / alternate mode uses a different base: don't copy the
    // primary item's per-rate row or guessed modifiers into alternate rows.
    const resolved=powerRollRow(pt,{journal});
    if(result.some(x=>x.power===resolved.power&&x.label===label&&JSON.stringify(x.row)===JSON.stringify(resolved.row)))return;
    result.push({power:resolved.power,row:resolved.row,source:resolved.source,label});
  };
  const profile=spellResolution(item);
  if(profile){
    // Catalog casts use the reviewed rating and current reference table, not
    // stale imported per-spell rows. No Power buttons on unrelated utility spells.
    const rate=profile.mode==="power"?profile.rate:profile.mode==="deferred"?profile.referencePower:null;
    if(validRate(rate)){
      const pt=profile.mode==="power"&&Array.isArray(s.powertable)?[...s.powertable]:Array(21).fill(null);
      pt[0]=rate;for(let i=3;i<=12;i++)pt[i]=null;
      const resolved=powerRollRow(pt,{journal});
      return [{power:resolved.power,row:resolved.row,source:resolved.source,label:null}];
    }
    return [];
  }
  const tech=isTechnique(item)?descriptionFor(item):null;
  // Prepared numeric fields are authoritative when the usepower checkbox is
  // enabled, as are the weapon's always-present physical rating and structured
  // spell/technique/other item data. Unchecked native defaults are ignored.
  const native=enabled(s.usepower)||(item.type==="weapon"&&String(s.category??"").toLowerCase()!=="gun");
  const structured=s.power&&typeof s.power==="object"&&validRate(rateOf(s.power))?s.power:null;
  const authoredRate=validRate(s.powerRate)?s.powerRate:null;
  const nativeRate=native&&validRate(rateOf(s.power))?s.power:null;
  const fallback=tech?.powerResult&&validRate(tech.powerRate)?tech.powerRate:null;
  // Catalog's explicit power field is distinct from model defaults. Restrict
  // it to Items that actually carry explicit power table data, not other
  // documents/stat-block magic power.
  const catalog=Object.hasOwn(data,"power")&&validRate(rateOf(data.power))?data.power:validRate(data.stats?.Power)?data.stats.Power:null;
  const isGun=item.type==="weapon"&&String(s.category??"").toLowerCase()==="gun";
  const primary=structured??nativeRate??authoredRate??fallback??(isGun?null:catalog);
  if(primary!=null){
    // Do not reuse blank/mismatched prepared native rows for registry-only or
    // catalog rates, e.g. Finale K20 with an unchecked native default K0.
    const nativeBase=rateOf(s.power),prepared=structured!=null||nativeRate!=null||authoredRate!=null&&validRate(nativeBase)&&Number(nativeBase)===Number(rateOf(primary));
    const table=ownRow(primary?.table)??ownRow(primary?.powerTable)??ownRow(s.powerTable)??(catalog!=null&&Number(rateOf(catalog))===Number(rateOf(primary))?ownRow(data.powerTable)??ownRow(data.stats?.powerTable):null);
    add(primary,{row:table,prepared});
  }
  const ranks=s.powerByDeityRank??data.powerByDeityRank;
  if(ranks&&typeof ranks==="object"&&!Array.isArray(ranks)){
    for(const [rank,info] of Object.entries(ranks)){
      add(info,{row:ownRow(info?.table)??ownRow(info?.powerTable)??ownRow(info?.power?.table),label:labelRank(rank)});
    }
  }
  // Some Magitech descriptions contain an alternate structured weapon table.
  // A weapon object with no numeric rating is not a valid reference.
  const weapon=s.weapon??data.weapon;
  if(weapon&&typeof weapon==="object"&&validRate(rateOf(weapon))){
    add(weapon,{row:ownRow(weapon.table)??ownRow(weapon.powerTable),label:"Weapon"});
  }
  return result;
}

/** Render already-resolved rows (for spellInfo snapshots) or a live item.
 * Native action cards retain their existing mechanics button; a free Post
 * gets a raw Roll and View link. Old card HTML is considered to avoid
 * adding a second badge where the weapon/spell card already has one.
 */
export function powerReferencesHTML(refs=[], {direct=true,existingContent="",description=""}={}){
  const buttons=[];
  for(const ref of refs){
    const {power,row,source,label}=ref;
    if(!validRate(power))continue;
    const heading=label?`${label} · Power ${power}`:`Power ${power}`;
    const duplicate=new RegExp(`data-sw25-power=["']${Number(power)}["']`).test(existingContent);
    if(!duplicate)buttons.push(powerButtonHTML(power,{row,source,label:direct?`View ${heading}`:`Table ${heading} · Roll / View`}));
    if(direct&&!duplicate)buttons.push(powerRollButtonHTML(power,{row,source,label:`Roll ${heading}`}));
  }
  // Some manual-only records expressly direct the reader to a Power Table but
  // omit the rating. Give the reader a search dialog, never infer K from prose.
  if(!refs.length&&!/data-sw25-(?:power|search)=/.test(existingContent)&&/\bpower[\s-]+tables?\b/i.test(String(description??"").replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ")))buttons.push(powerSearchButtonHTML());
  return buttons.length?`<div class="sw25-item-power-reference" aria-label="Raw Power Table reference (does not activate the item)">${buttons.join(" ")}</div>`:"";
}
export const itemPowerReferencesHTML=(item,options={})=>powerReferencesHTML(itemPowerReferences(item,options),{description:item?.system?.description??"",...options});
