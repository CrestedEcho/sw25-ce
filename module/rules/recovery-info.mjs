/** Recognize verifiable Power-based recovery items, not arbitrary items that
 * happen to have a Power table. Catalog notes are structured records; the
 * exact "Restores Power N HP/MP" metadata is present on official consumables.
 * Homebrew can explicitly limit custom Apply Power to Heal HP / Restore MP.
 */
export function recoveryKind(item){
  const s=item?.system??{},data=item?.flags?.["sw25-ce"]?.data??{};
  if(item?.type!=="consumable"||!s.usepower||s.usedice||s.usedice1||s.usedice2||s.usedice3||s.useeffect)return null;
  const rate=typeof s.power==="object"?s.power?.rate:s.power;
  if(rate==null||rate===""||!Number.isInteger(Number(rate))||Number(rate)<0||Number(rate)>100)return null;
  const types=Array.isArray(s.powerTypesButton)?s.powerTypesButton.filter(Boolean):typeof s.powerTypesButton==="string"?s.powerTypesButton.split(/[, ]+/).filter(Boolean):[];
  if(s.applypower==="custom"&&types.length===1&&["hr","mr"].includes(types[0]))return types[0]==="hr"?"hp":"mp";
  const match=data.category==="consumables"&&String(data.notes??"").match(/^Restores Power\s+\d+(?:\s*\+\s*\d+)?\s+(HP|MP)(?:\s|$|[.,(])/i);
  return match?match[1].toLowerCase():null;
}
const num=v=>Number.isFinite(Number(v))?Number(v):0;
export function recoveryPowerPt(item){
  const s=item.system,pt=Array.isArray(s.powertable)&&s.powertable.length>=21?[...s.powertable]:Array(21).fill(null);
  pt[0]=Number(s.power?.rate??s.power);pt[1]=13;
  const stats=item.flags?.["sw25-ce"]?.data?.stats,sourceRow=Number(stats?.Power)===pt[0]?stats.powerTable:null;
  for(let i=0;i<10;i++)if(pt[i+3]==null||pt[i+3]==="")pt[i+3]=s.power?.table?.[i]??s["pt"+(i+3)]??sourceRow?.[i]??null;
  if(pt[13]==null)pt[13]=num(s.powerbase);
  // Legacy consumable imports put their explicit +N recovery bonus into
  // dmod (used by weapons only in native preparation). Include it once on
  // a confirmed catalog item, not an arbitrary weapon modifier.
  const catalogBonus=item.flags?.["sw25-ce"]?.data?.stats?.["Add'l Dmg"];
  if(/^[-+]\d+$/.test(String(catalogBonus??""))&&Number(catalogBonus)===Number(s.dmod))pt[13]=num(pt[13])+Number(s.dmod);
  if(pt[18]==null)pt[18]=num(s.pharmtool);
  // Recovery may use a pharmacy tool; weapon-only crit and damage modifiers
  // do not apply, and healing can never generate a critical chain.
  for(const i of [16,17,19])pt[i]=0;
  return pt;
}
export function recoveryDescription(item){
  const raw=String(item?.system?.description??"");
  if(!recoveryKind(item))return raw;
  // The catalog duplicates Power and weapon-stat tables in the description.
  // Remove ONLY those generated tables, leaving actual custom rules and prose.
  return raw.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi,table=>{
    const head=table.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/i)?.[0]??"";
    const plain=head.replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ").replace(/\s+/g," ").trim();
    return /^power roll\s/i.test(plain)||(/^stance\s+power\s+crit\b/i.test(plain))?"":table;
  });
}
