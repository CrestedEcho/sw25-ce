/** Attribution of prepared aggregate effect modifiers, without simulating or reapplying
 * Foundry effects. Only split additive effects when their sum agrees exactly with the
 * actual prepared value. Non-additive or otherwise unexplained totals are kept intact.
 */
export function additiveRollSources(actor) {
  const byKey={};
  const effects=Array.from(actor?.allApplicableEffects?.()??actor?.effects??[]);
  for(const e of effects) {
    if(e.disabled||e.isSuppressed||e.duration?.expired===true)continue;
    const normalized=typeof globalThis.sw25EffectChanges==="function";
    const changes=Array.from(globalThis.sw25EffectChanges?.(e)??e.system?.changes??e.changes??[]);
    for(const c of changes) {
      if(typeof c?.key!=="string"||!c.key.startsWith("system."))continue;
      const slot=byKey[c.key]??={parts:[],unknown:false};
      const type=c.type??({2:"add"}[c.mode]??"unknown");
      const value=Number(c.value)*(type==="subtract"&&!normalized?-1:1);
      if(!["add","subtract"].includes(type)||!Number.isFinite(value)) {slot.unknown=true;continue;}
      if(value)slot.parts.push({label:e.name??"Active effect",value,kind:"effect"});
    }
  }
  return byKey;
}
/** Return components that add to preparedTotal, or one honest aggregate row. */
export function explainedRollParts(preparedTotal,label,source) {
  const total=Number(preparedTotal)||0;
  const parts=source?.parts??[];
  if(!source?.unknown&&parts.length&&Math.abs(parts.reduce((sum,p)=>sum+p.value,0)-total)<1e-9)
    return parts.map(p=>({...p,label:`${p.label} (${label})`}));
  return total?[{label,value:total,kind:"effect"}]:[];
}
