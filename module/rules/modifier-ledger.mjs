/** Human-readable modifier ledger for active effects and existing manual fields.
 * All edits use the existing actor/ActiveEffect documents and actual CE modifiers. */
import { ACTOR_TARGETS } from "./engine.mjs";
import { MODIFIER_KEYS } from "./techniques.mjs";
import { techniqueEffect, remainingSeconds } from "./technique-effects.mjs";
import { nativeEffectTiming, readEffectClock } from "./effect-clock.mjs";
const SYS="sw25-ce";
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const get=(o,k)=>k.split(".").reduce((a,b)=>a?.[b],o);
const fmt=v=>Number.isFinite(Number(v))&&String(v).trim()!==""?`${Number(v)>=0?"+":""}${Number(v)}`:String(v??"");
const LEGACY_FIELDS=Object.freeze({
  "attributes.hitmod":["Accuracy","hitmod"],"attributes.dmod":["Physical damage","dmod"],
  "attributes.ltmod":["Lethal Technique","ltmod"],"attributes.crmod":["Critical Ray","crmod"],
  "attributes.dodgemod":["Evasion","dodgemod"],"attributes.dreduce":["Damage reduction","dreduce"],
  "attributes.ppmod":["Defense","ppmod"],"attributes.mppmod":["Magic defense","mppmod"],
  "attributes.move.movemod":["Movement","movemod"],"lootmod":["Loot roll","lootmod"],
});
export function overrideTargetLabel(target) {
  const special={"hp.max":"Maximum HP","mp.max":"Maximum MP",evasion:"Evasion",defense:"Defense",accuracy:"Accuracy",move:"Movement",loot:"Loot roll"};
  if(special[target])return special[target];
  if(target.startsWith("ability."))return target.split(".")[1].toUpperCase()+" score";
  const schools={sc:"Truespeech",cn:"Spiritualism",wz:"Deep Magic",pr:"Divine",mt:"Magitech",fr:"Fairy",dr:"Nature",dm:"Summoning",ab:"Abyssal",bm:"Arcane"};
  if(target.startsWith("magic.power."))return (schools[target.split(".")[2]]??target)+" Magic Power";
  return target;
}
function labelFor(key) {
  if(MODIFIER_KEYS[key])return MODIFIER_KEYS[key];
  const raw=key.replace(/^system\./,"");
  for(const category of Object.values(globalThis.CONFIG?.SW25?.Effect??{})){
    const loc=category?.[raw];if(loc)return globalThis.game?.i18n?.localize(loc)??raw;
  }
  return raw;
}
export function describeChange(c) {
  let mode=c.mode??({custom:0,multiply:1,add:2,downgrade:3,upgrade:4,override:5,subtract:2}[c.type]??2);
  const v=c.type==="subtract"&&c.mode==null?-Number(c.value):c.value;
  const display=Number(mode)===2?fmt(v):Number(mode)===1?"×"+v:Number(mode)===5?"Set "+v:Number(mode)===3?"At most "+v:Number(mode)===4?"At least "+v:String(v??"");
  return {label:labelFor(c.key??""),value:display};
}
export function durationText(effect,{combat=null,worldTime=0}={}) {
  const meta=techniqueEffect(effect);
  if(meta?.sustained)return "While sustained";
  if(meta?.condition)return "Until "+meta.condition+" ends";
  const clock=readEffectClock(effect);
  if(clock.expired)return "Expired";
  if(meta) {
    const seconds=remainingSeconds(meta,combat,worldTime);
    if(seconds!=null)return meta.rounds&&meta.combatId===combat?.id?`${Math.ceil(seconds/10)} rounds`:`${Math.ceil(seconds)} seconds`;
  }
  if(effect.duration?.label)return effect.duration.label;
  if(clock.rounds!=null&&clock.combat===combat?.id)return `${Math.max(0,Number(clock.startRound??combat.round)+Number(clock.rounds)-Number(combat.round))} rounds`;
  if(clock.seconds!=null&&clock.startTime!=null)return `${Math.max(0,Math.ceil(Number(clock.startTime)+Number(clock.seconds)-Number(worldTime)))} seconds`;
  if(clock.rounds!=null)return `${clock.rounds} rounds`;
  if(clock.seconds!=null)return `${clock.seconds} seconds`;
  return clock.expiry?"Until "+clock.expiry:"Manual / no expiry";
}
export function modifierRows(actor,options={}) {
  const sd=actor.system??{},effectList=Array.from(actor.allApplicableEffects?.()??actor.effects??[]);
  const rows=effectList.map(e=>{
    const changes=Array.from(globalThis.sw25EffectChanges?.(e)??e.system?.changes??e.changes??[]).map(describeChange);
    const meta=techniqueEffect(e);
    const duration=durationText(e,options);
    const state=e.disabled?"Disabled":e.isSuppressed?"Suppressed":readEffectClock(e).expired?"Expired":"Active";
    return {id:e.id,name:e.name??"Effect",source:e.flags?.sw25?.sourceName??(e.flags?.[SYS]?.manualModifier?"Manual adjustment":e.parent?.name??actor.name),
      changes:changes.length?changes:[{label:meta?.manual?"Manual / conditional":"Status or narrative effect",value:"—"}],duration,state,direct:e.parent?.uuid===actor.uuid||actor.effects?.get?.(e.id)===e};
  });
  for(const [path,[name,reason]] of Object.entries(LEGACY_FIELDS)){
    const value=get(sd,path);if(!Number(value))continue;
    rows.push({legacy:path,name:"Manual adjustment",source:actor.flags?.[SYS]?.modWhy?.[reason]||"Existing sheet modifier",changes:[{label:name,value:fmt(value)}],duration:"Until cleared",state:"Active"});
  }
  for(const target of Object.keys(ACTOR_TARGETS)){
    const o=sd.overrides?.[target.replace(/\./g,"_")]??sd.overrides?.[target];
    if(!o)continue;
    const locked=o.locked===true&&o.value!=null&&o.value!==""&&Number.isFinite(Number(o.value));
    if(!locked&&!Number(o.mod))continue;
    const changes=[];
    if(Number(o.mod))changes.push({label:overrideTargetLabel(target)+" (misc.)",value:fmt(o.mod)});
    if(locked)changes.push({label:overrideTargetLabel(target)+" (locked)",value:"Set "+Number(o.value)});
    rows.push({persistent:target,name:"Persistent stat override",source:locked?"Overrides derived value":"Rule-engine adjustment",changes,duration:"Until cleared",state:"Active"});
  }
  return rows;
}
export function manualEffectData(actor,{name,key,value,rounds=0},combat=null,worldTime=0) {
  if(!Object.hasOwn(MODIFIER_KEYS,key)||!String(name??"").trim()||String(value??"").trim()===""||!Number.isFinite(Number(value))||Math.abs(Number(value))>1000||Number(value)===0)throw Error("Choose a supported attribute, name, and nonzero modifier (−1000 to +1000).");
  const r=Number(rounds);if(!Number.isInteger(r)||r<0||r>9999)throw Error("Duration must be 0 (manual) or 1–9999 rounds.");
  const change={key,value:String(Number(value)),priority:20};
  return {name:String(name).trim().slice(0,120),img:"icons/svg/aura.svg",origin:actor.uuid,disabled:false,transfer:false,
    changes:[{...change,mode:2}],system:{changes:[{...change,type:"add"}]},...nativeEffectTiming(r?{rounds:r}:{},combat,worldTime),
    flags:{[SYS]:{manualModifier:true},sw25:{sourceName:"Manual adjustment",sourceId:actor.uuid}}};
}
async function addModifier(actor) {
  const values=await foundry.applications.api.DialogV2.prompt({window:{title:"Add manual modifier"},content:`<div class="sw-modifier-dialog"><label>Name / reason <input name="effectName" type="text" required placeholder="e.g. Difficult terrain"></label><label>Attribute <select name="key">${Object.entries(MODIFIER_KEYS).map(([key,value])=>`<option value="${escape(key)}">${escape(value)}</option>`).join("")}</select></label><label>Modifier (+ or −) <input type="number" name="value" value="1" step="1" min="-1000" max="1000"></label><label>Duration (rounds; 0 = until removed) <input name="rounds" type="number" min="0" max="9999" step="1" value="0"></label></div>`,ok:{label:"Add modifier",callback:(_e,b)=>({name:b.form.elements.effectName.value,key:b.form.elements.key.value,value:b.form.elements.value.value,rounds:b.form.elements.rounds.value})},rejectClose:false}).catch(()=>null);
  if(values&&actor.isOwner)await actor.createEmbeddedDocuments("ActiveEffect",[manualEffectData(actor,values,game.combat?.started?game.combat:null,game.time?.worldTime??0)]);
}
async function editLegacy(actor,path) {
  if(!Object.hasOwn(LEGACY_FIELDS,path)||!actor.isOwner)return;
  const [name,reason]=LEGACY_FIELDS[path];
  const values=await foundry.applications.api.DialogV2.prompt({window:{title:"Edit manual "+name},content:`<label>Modifier <input name="value" type="number" min="-1000" max="1000" value="${escape(get(actor.system,path)??0)}"></label><label>Reason <input name="reason" value="${escape(actor.flags?.[SYS]?.modWhy?.[reason]??"")}"></label><p>Set to zero to clear this existing adjustment.</p>`,ok:{label:"Save",callback:(_e,b)=>({value:Number(b.form.elements.value.value),reason:b.form.elements.reason.value})},rejectClose:false}).catch(()=>null);
  if(values&&actor.isOwner&&Number.isFinite(values.value)&&Math.abs(values.value)<=1000)await actor.update({[`system.${path}`]:values.value,[`flags.${SYS}.modWhy.${reason}`]:values.reason});
}
export function insertModifierLedger(app,root) {
  const actor=app.actor,tab=root.querySelector('.tab[data-tab="effects"]');
  if(!tab||tab.querySelector(".sw-mod-ledger"))return;
  const editable=app.isEditable&&actor.isOwner;
  const rows=modifierRows(actor,{combat:game.combat?.started?game.combat:null,worldTime:game.time?.worldTime??0});
  const box=document.createElement("section");box.className="panel sw-mod-ledger";
  box.innerHTML=`<header><h3>Effects &amp; Modifiers</h3>${editable?'<button type="button" data-mod-act="add">+ Manual modifier</button>':""}</header><p class="hint">Review the source and affected statistics. Temporary bonuses only take effect after applying them; disabled and suppressed effects do not count.</p>${rows.length?`<table><thead><tr><th>Effect / source</th><th>Attribute &amp; modifier</th><th>Time / status</th>${editable?"<th>Manage</th>":""}</tr></thead><tbody>${rows.map(r=>`<tr class="${r.state==="Active"?"":"sw-mod-muted"}"><td><strong>${escape(r.name)}</strong><small>${escape(r.source)}</small></td><td>${r.changes.map(c=>`<div>${escape(c.label)} <b>${escape(c.value)}</b></div>`).join("")}</td><td>${escape(r.duration)}<small>${escape(r.state)}</small></td>${editable?`<td>${r.persistent?"Edit below":r.legacy?`<button type="button" data-mod-act="legacy" data-mod-id="${escape(r.legacy)}">Edit</button>`:r.direct?`<button type="button" data-mod-act="edit" data-mod-id="${escape(r.id)}">Edit</button> <button type="button" data-mod-act="toggle" data-mod-id="${escape(r.id)}">${r.state==="Disabled"?"Enable":"Disable"}</button> <button type="button" data-mod-act="remove" data-mod-id="${escape(r.id)}">Remove</button>`:"Item-provided"}</td>`:""}</tr>`).join("")}</tbody></table>`:"<p>No active or manual modifiers.</p>"}`;
  tab.prepend(box);
  if(!editable)return;
  box.addEventListener("click",async ev=>{
    const button=ev.target.closest("[data-mod-act]");if(!button||!actor.isOwner||!app.isEditable)return;
    ev.preventDefault();ev.stopPropagation();
    const action=button.dataset.modAct,id=button.dataset.modId;
    try{
      if(action==="add")return await addModifier(actor);
      if(action==="legacy")return await editLegacy(actor,id);
      const e=actor.effects.get(id);if(!e)return;
      if(action==="edit")return e.sheet.render(true);
      if(action==="toggle")return await e.update({disabled:!e.disabled});
      if(action==="remove"&&await foundry.applications.api.DialogV2.confirm({window:{title:"Remove modifier?"},content:`<p>Remove ${escape(e.name)}?</p>`,rejectClose:false})&&actor.isOwner)return await e.delete();
    }catch(e){ui.notifications.warn(e.message);}
  });
}
