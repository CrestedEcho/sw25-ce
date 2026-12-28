import {nativeEffectTiming} from "./effect-clock.mjs";
import { SYS, TECHNIQUE_CLASSES, MODIFIER_KEYS, expiryFor, effectExpired } from "./techniques.mjs";
const n=v=>Number(v)||0;
export const SB_MODIFIERS=Object.freeze({
  "system.attributes.efppmod":"defense",
  "system.attributes.efhitmod":"accuracy",
  "system.attributes.efdodgemod":"evasion",
  "system.attributes.efdmod":"damage",
  "system.effect.vitres":"fortitude",
  "system.effect.mndres":"willpower",
  "system.effect.init":"initiative",
  "system.attributes.move.efmovemod":"movement",
});
const safe= v=>String(v??"").replace(/[&<>]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[x]);
export function changesSummary(changes=[]) {return changes.map(c=>`${MODIFIER_KEYS[c.key]??c.key} ${n(c.value)>=0?"+":""}${n(c.value)}`).join(", ");}
export function techniqueEffectData({item,actor,result,part=null,combat=null,worldTime=0,cardId=null,outcome="full",targetType="character",ringEnabled=false,ringColor=null}) {
  const source=actor.uuid??`Actor.${actor.id}`, type=item.type, slug=String(item.flags?.[SYS]?.slug??item.name).toLowerCase().replace(/[^a-z0-9]+/g,"-");
  const expiry=expiryFor(outcome==="temporary"?{rounds:1}:result.duration,combat,worldTime);
  const changes=result.changes??[], supported=targetType==="character"?changes:changes.filter(c=>Object.hasOwn(SB_MODIFIERS,c.key));
  const unsupported=changes.filter(c=>!supported.includes(c));
  const meta={source,sourceId:actor.id,itemId:item.id,slug,type,stackGroup:result.stackGroup??slug,part,cardId,...expiry,changes:supported,manual:result.manual??"",color:TECHNIQUE_CLASSES[type]?.ring??"#bfae88"};
  const manual=[result.manual,unsupported.length?`Manual stat-block modifier(s): ${changesSummary(unsupported)}`:""].filter(Boolean).join(" ");
  return {name:item.name,img:item.img||"icons/svg/aura.svg",origin:item.uuid??null,disabled:false,transfer:false,
    changes:supported.map(c=>({key:c.key,mode:2,value:String(c.value),priority:20})),
    system:{changes:supported.map(c=>({key:c.key,type:"add",value:String(c.value),priority:20}))},
    statuses:[`sw25-technique-${slug}`],...nativeEffectTiming(expiry.duration,combat,worldTime),
    description:`<p>${safe(changesSummary(supported))}</p>${manual?`<p>${safe(manual)}</p>`:""}`,
    flags:{[SYS]:{techniqueEffect:meta},sw25:{sourceName:actor.name,sourceId:source},...(ringEnabled?{"status-effects-rings":{label:item.name,color:/^#[0-9a-f]{6}$/i.test(ringColor??"")?ringColor:TECHNIQUE_CLASSES[type]?.ring??"#bfae88"}}:{})}};
}
export const techniqueEffect=e=>e?.flags?.[SYS]?.techniqueEffect??null;
export function replacementEffects(effects, data) {
  const m=techniqueEffect(data);
  if(!m) return [];
  return Array.from(effects??[]).filter(e=>{
    const x=techniqueEffect(e);
    if(!x) return false;
    return (x.stackGroup===m.stackGroup && x.part===m.part && (m.type!=="phasearea"||x.source===m.source)) || (m.sustained&&x.sustained&&x.source===m.source);
  });
}
export function expiredTechniqueEffects(effects, now) {return Array.from(effects??[]).filter(e=>{const m=techniqueEffect(e);return !!m&&effectExpired(m,now);});}
export function remainingSeconds(meta,combat,worldTime) {
  if(meta?.sustained||meta?.condition) return null;
  if(meta.combatId&&meta.combatId===combat?.id&&meta.rounds&&meta.startRound!=null) return Math.max(0,(n(meta.startRound)+n(meta.rounds)-n(combat.round))*10);
  return meta.expiresAt==null?null:Math.max(0,meta.expiresAt-Math.max(n(worldTime),n(meta.virtualTimeFloor)));
}
function addPair(pair,v) {if(pair){pair.value=n(pair.value)+v;pair.fixed=n(pair.fixed)+v;}}
function damagePlus(raw,v) {
  // Preserve the usual 2d, 2d+3, 2d-1 notation. Conditional/nonstandard formulas remain manual.
  const m=String(raw??"").trim().match(/^(\d+d(?:6)?)(?:\s*([+-])\s*(\d+))?$/i);
  if(!m)return raw;
  const k=(m[2]==="-"?-1:1)*n(m[3])+v;
  return m[1]+(k>0?`+${k}`:k<0?String(k):"");
}
/** The NPC/monster stat-block sheet is a separate derived view: the PC paths are not stored
 * on system.sb. Overlay only supported numeric modifiers, scoped to an explicit selected
 * section, never change source or recalculate locked overrides. */
export function applyTechniqueStats(view,effects) {
  if(!view?.parts?.length) return view;
  const locked=new Set(view.locked??[]);
  for(const e of Array.from(effects??[])){
    const m=techniqueEffect(e)??e.flags?.[SYS]?.spellEffect??e.flags?.[SYS]?.statblockEffect;
    if(!m||e.disabled||e.isSuppressed||e.duration?.expired===true)continue;
    const indices=Number.isInteger(m.part)?[m.part]:view.parts.length===1?[0]:[];
    // Use the effect's live change rows, not a stale copy in the flags: GM edits work.
    const changes=globalThis.sw25EffectChanges?.(e)??e.system?.changes??e.changes??m.changes??[];
    for(const c of changes){
      if(c.mode!=null?Number(c.mode)!==2:(c.type!=null&&c.type!=="add"))continue;
      const path=SB_MODIFIERS[c.key],v=n(c.value); if(!path||!v)continue;
      if(path==="fortitude"||path==="willpower") {if(!locked.has(path+".value")&&!locked.has(path+".fixed"))addPair(view[path],v);continue;}
      if(path==="initiative"){if(!locked.has("initiative"))view.initiative=n(view.initiative)+v;continue;}
      if(path==="movement"){if(!locked.has("movement.ground")&&view.movement?.ground!=null){view.movement.ground=Math.max(0,n(view.movement.ground)+v);view.movementSpeed=view.movement.ground;}continue;}
      for(const i of indices){
        const p=view.parts[i];if(!p)continue;
        const k=`parts.${i}.${path}`;
        if(path==="accuracy"||path==="evasion"){if(!locked.has(k+".value")&&!locked.has(k+".fixed"))addPair(p[path],v);}
        if(path==="defense"&&!locked.has(k))p.defense=Math.max(0,n(p.defense)+v);
        if(path==="damage"&&!locked.has(k))p.damage=damagePlus(p.damage,v);
      }
    }
  }
  return view;
}
