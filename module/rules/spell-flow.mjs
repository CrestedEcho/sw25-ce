/* sw25-ce: PC spell casting flow (Foundry side). Pure parts: spell-pay.mjs, spell-card.mjs.
 * Name click -> description card (never touches MP). Cast -> cast window (metamagic, cost, pay with MP / Mako Stone)
 * -> pay once and post a persisted cast card. Explicit check, resistance, power, and application steps.
 */
import { spellMpValue } from "./spell-mp.mjs";
import { usesSbPool, sbPoolInfo, sbMagicPower, sbSpellItem, sbCastExtraHTML, spellHasPower } from "./sb-spell.mjs";
import { spellMeta, defaultCost, applySbCost } from "./sb-cast.mjs";
import { castIsWhisper } from "./sb-play.mjs";
import { resolveInfluenceSurcharge } from "./spell-cast.mjs";
import { castOptionsFor } from "./spell-ui.mjs";
import { hasPowerObject } from "./spell-power.mjs";
import { rollMessageData, currentRollMode, rollModeFields } from "./dice-fx.mjs";
import { usableStones, makoLimit, finalCost, payPlan, stoneAfterPay, mpLine, shortLine } from "./spell-pay.mjs";
import { conditionFor } from "./conditions.mjs";
import { selectedSpellActivation, resolveSpellCheck } from "./spell-activation.mjs";
import { spellCastingBonus } from "./spell-activation.mjs";
import { spellInfo, descCardHTML, castCardHTML, castWindowHTML, rowData, effectData, spellTargetMode } from "./spell-card.mjs";
import { checkPartsFor, breakdownHTML, criticalPartsFor } from "./roll-breakdown.mjs";
import { resistanceMode, renderResistancePanel, outcomeForTarget, tokenForTarget, linkedResistance, registerResistanceRefresh } from "./resistance-flow.mjs";
import { startPowerChain, continuePowerChain } from "../helpers/powerroll.mjs";
import { powerChainHTML } from "./damage-card.mjs";
import { applyHitsToActor, damageForPart, postApplyResults } from "./apply-damage.mjs";
import { itemEffectTemplates, applyItemEffectCopies, currentEffectClock } from "./item-effect-transfer.mjs";
import { sbParts } from "./part-pick.mjs";
import { resolveTargetTokensOrWarn } from "../helpers/target-chips.mjs";
import { toggleBeltSlot, slotsArray } from "../ce7/belt-logic.mjs";

const beltN = () => { try { return Number(game.settings.get("sw25-ce", "beltSlots")) || 6; } catch { return 6; } };

/** Spell name clicked: post the description. MP is never touched. */
export async function postSpellDescription(actor, item) {
  const info = spellInfo(item);
  info.description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(info.description ?? "", { relativeTo: item });
  const gmOnly=usesSbPool(actor)&&castIsWhisper(spellMeta(item),actor.getFlag?.("sw25-ce","sbSpellGmOnly")??{});
  if(gmOnly&&!actor.isOwner)return;
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: descCardHTML(info),...(gmOnly?{whisper:[...new Set([game.user.id,...ChatMessage.getWhisperRecipients("GM").map(u=>u.id)])]}:{}) });
}

/**
 * Cast window. Resolves { base, targets, meta, surcharge, adjust, spendMP, stoneIds, part, hp, rank } or null (Cancel).
 * sb = stat-block context ({ pool, meta }) -> MP from a stat-block part (picker when multi-part), no Mako Stones,
 * Spend MP always ticked, HP cost / deity rank rows when the spell lists them.
 */
export async function openCastWindow(actor, item, sb = null) {
  const info = spellInfo(item);
  let base = Math.max(0, Number(spellMpValue(item.system ?? {})) || 0);
  if (sb?.meta?.cost?.base != null && !(base > 0)) base = Number(sb.meta.cost.base) || 0;
  const opt = await castOptionsFor(actor, item);
  const sur = opt.surcharges?.[0] ? {...opt.surcharges[0],label:opt.surcharges[0].source??""} : null;
  const stones = sb ? [] : usableStones(actor.items);
  const limit = sb ? 1 : makoLimit(actor.system?._rules?.active);
  const poolOf = (f) => (sb ? sb.pool.choices[Number(f?.elements?.part?.value ?? sb.pool.index)] ?? sb.pool : null);
  const mp0 = sb ? sb.pool.mp : Number(actor.system?.mp?.value) || 0; const mpMax0 = sb ? sb.pool.mpMax : Number(actor.system?.mp?.max) || 0;
  const esc = foundry.utils.escapeHTML;
  const extraHTML = sb ? sbCastExtraHTML({ pool: sb.pool, hp: sb.meta?.cost?.hp ?? 0, ranks: sb.meta?.ranks ?? null }, esc) : "";
  const content = castWindowHTML({ info, base, mp: mp0, mpMax: mpMax0, targets: opt.targets, sur, stones, limit, nTargets: game.user.targets?.size || 1,
    ...(sb ? { poolLabel: `${sb.pool.name || "Stat block"} MP`, spendLabel: "Spend MP (stat block)", allowNoMP: true, extraHTML } : {}) });
  const read = (f) => {
    const E = f.elements; const ids = [...f.querySelectorAll('input[name="stone"]:checked')].map((x) => x.value);
    const rank = E.rank?.value ?? null; const b = sb && rank ? defaultCost(sb.meta, rank) : base;
    const influence=resolveInfluenceSurcharge(sur,{outside:!!E.out?.checked,rank:E.influenceRank?.value,manual:E.influenceManual?.value});
    const missingInfluenceRank=!influence.valid;
    return { base: b, targets: opt.targets ? Number(E.targets?.value) || 1 : 1, meta: Number(E.meta?.value) || 1,
      surcharge: influence.mp, influenceRank:influence.rank, manualInfluence:influence.manual, missingInfluenceRank, adjust: Number(E.adjust?.value) || 0, spendMP: !!E.spendMP?.checked, stoneIds: ids,
      activation: selectedSpellActivation(info.activation, E.activation?.value).id,
      part: E.part ? Number(E.part.value) : (sb?.pool.index ?? null), hp: E.hp ? Math.max(0, Number(E.hp.value) || 0) : 0, rank };
  };
  const plan = (r, f) => { const pl = poolOf(f);
    return payPlan({ cost: finalCost(r), mp: pl ? pl.mp : mp0, mpMax: sb ? null : mpMax0, spendMP: r.spendMP, stones: r.stoneIds.map((id) => stones.find((s) => s.id === id)), limit }); };
  return foundry.applications.api.DialogV2.wait({
    window: { title: `Cast ${item.name}` }, position: { width: 420 }, content, classes: ["sw25-castwin-app"],
    render: (_e, dlg) => {
      const f = dlg.element.querySelector("form") ?? dlg.element;
      const upd = (ev) => {
        const boxes = [...f.querySelectorAll('input[name="stone"]')];
        if (ev?.target?.name === "stone" && boxes.filter((b) => b.checked).length > limit) { ev.target.checked = false; ui.notifications.info(`Only ${limit} Mako Stone${limit > 1 ? "s" : ""} per cast.`); }
        const r = read(f); const p = plan(r, f);
        f.querySelector(".sw25-cw-cost").textContent = p.cost;
        const pl = poolOf(f); const pe = f.querySelector(".sw25-cw-pool"); if (pl && pe) pe.textContent = `${pl.mp} / ${pl.mpMax}`;
        f.querySelector(".sw25-cw-plan").textContent = mpLine(p);
        const w = f.querySelector(".sw25-cw-warn"); const s = shortLine(p);
        w.hidden = !s&&!r.missingInfluenceRank; w.textContent = r.missingInfluenceRank ? "Choose a deity rank or enter a non-negative whole MP surcharge before casting outside its influence." : s ? `⚠ ${s} You can still cast (GM's call).` : "";
      };
      f.querySelectorAll(".sw25-cw-step").forEach((b) => b.addEventListener("click", (ev) => {
        ev.preventDefault(); const i = f.querySelector(`input[name="${b.dataset.step}"]`);
        i.value = Math.max(Number(i.min), (Number(i.value) || 0) + Number(b.dataset.d)); upd();
      }));
      f.addEventListener("change", upd); f.addEventListener("input", upd); upd();
    },
    buttons: [
      { action: "cast", label: "Post Cast", icon: "fa-solid fa-wand-sparkles", default: true, callback: (_e, b) => {const r=read(b.form??b.closest("form"));if(r.missingInfluenceRank){ui.notifications.warn("Choose a deity rank or enter a non-negative whole MP surcharge before casting outside its influence.");return null;}return r;} },
      { action: "cancel", label: "Cancel", icon: "fa-solid fa-xmark", callback: () => null },
    ],
    rejectClose: false,
  }).then((r) => {
    if (!r || typeof r !== "object") return null;
    const pl = sb ? (sb.pool.choices[r.part] ?? sb.pool) : null;
    return { ...r, stones, limit, mp: pl ? pl.mp : mp0, mpMax: sb ? null : mpMax0 };
  }).catch(() => null);
}

/** Take the payment: actor MP and stone points/stack/deletion (belt slot cleared). */
async function takePayment(actor, p) {
  if (p.fromMP > 0) await actor.update({ "system.mp.value": p.mpAfter });
  for (const s of p.stones) {
    const it = actor.items.get(s.id); if (!it) continue;
    const r = stoneAfterPay(it, s.pay);
    if (r.delete) {
      const b = toggleBeltSlot(slotsArray(actor.system.belt?.slots), it.id, false, beltN());
      if (b.changed) await actor.update({ "system.belt.slots": b.slots });
      await it.delete();
    } else if (r.update) await it.update(r.update);
  }
}
/** Stat block payment: MP (and HP cost) from the chosen part's current values (max values never change). */
async function takeSbPayment(actor, p, r) {
  const raw = actor._source.system?.sb ?? {}; const view = actor.system.sbView ?? {};
  const rawParts = Array.isArray(raw.parts) ? raw.parts : Object.values(raw.parts ?? {});
  const out = applySbCost(rawParts, view.parts ?? [], { mp: p.fromMP, hp: r.hp || 0, partIndex: r.part });
  if (out.index >= 0 && (p.fromMP || r.hp)) await actor.update({ "system.sb.parts": out.parts });
  return out;
}
const SYS="sw25-ce", castLocks=new Set(), actorLocks=new Set();
const getCard=m=>m?.flags?.[SYS]?.spellWorkflow;
const setCard=(m,c)=>m.setFlag(SYS,"spellWorkflow",c);
const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const owns=(m,a)=>!!(a?.isOwner&&(m.isOwner||game.user.isGM));
const authorId=m=>m.author?.id??(typeof m.author==="string"?m.author:null)??m.user?.id??m._source?.author??m._source?.user;
const scene=()=>globalThis.canvas?.scene?.id??null;
const casterOnly=info=>/^(caster|self)$/i.test(String(info.target??"").trim());
const powerOf=(sys,info)=>!info.deferredBullet&&(hasPowerObject(sys)||spellHasPower(sys)||sys?.usepower===true&&sys?.power!=null);
const whisperOf=m=>Array.from(m.whisper??[]).map(u=>u.id??u);
async function cardActor(c){try{const a=await fromUuid(c.actorUuid);return a?.documentName==="Actor"?a:a?.actor??null;}catch{return null;}}
async function cardItem(c,a){try{return a.items.get(c.itemId)??(c.itemUuid?await fromUuid(c.itemUuid):null);}catch{return null;}}
function castAudience(isSb,item,hasPower,actor){
  const mode=currentRollMode();
  if(mode==="blindroll")return null; // a player-owned interactive card cannot contain a hidden result.
  if(isSb)return [...new Set([game.user.id,...ChatMessage.getWhisperRecipients("GM").map(u=>u.id)])];
  return rollModeFields(mode,{selfId:game.user.id,gmIds:Array.from(game.users??[]).filter(u=>u.isGM).map(u=>u.id)}).whisper;
}
function spellPt(item,info){
  const s=item.system??{}, rate=Number(info.powerRate??s.power?.rate??s.power?.value??s.power);
  if(!Number.isInteger(rate)||rate<0||rate>100) return null;
  const pt=Array.isArray(s.powertable)?[...s.powertable]:Array(21).fill(0);pt[0]=rate;
  const hasNumber=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
  const delta=hasNumber(s.totalcvalue)&&hasNumber(s.cvalue)?Number(s.totalcvalue)-Number(s.cvalue):0;
  pt[1]=info.heal?13:(Number(s.powerCrit)||Number(s.cvalue)||10)+delta;
  for(let i=0;i<10;i++)pt[3+i]=info.powerRow?.[i]??s.power?.table?.[i]??s["pt"+(i+3)]??null;
  pt[13]=Number(s.powerbase)||0;
  return pt;
}
function shell(info,{mode,pay,actorName,costNote}){
  // The old hash-based apply buttons only remain for historical chat cards.
  const {html}=castCardHTML({...info,embeddedEffects:false,status:null,deferredBullet:false},{mode,pay,actorName,costNote});
  return html.replace(/<div class="sw25-sc-roll">No automated effect is configured\. Resolve the listed effect manually\.<\/div>/,`<div class="sw25-spell-workflow"></div>`);
}
/** Cast window -> pay once -> posted card. No dice are rolled until its explicit
 * Casting button. No-check spells enter the automatically resolved state. */
export async function castSpellFlow(actor,item,opts={}){
  if(!actor?.isOwner||!item)return;
  if(actorLocks.has(actor.uuid))return ui.notifications.warn("Another cast is being posted for this actor.");
  const isSb=!!opts.sb||usesSbPool(actor);
  let sb=null, original=item;
  if(isSb&&usesSbPool(actor)){
    const raw=actor._source.system?.sb??{},view=actor.system.sbView??{},rawParts=Array.isArray(raw.parts)?raw.parts:Object.values(raw.parts??{});
    sb={pool:sbPoolInfo(rawParts,view.parts??[],opts.sb?.partIndex??null),meta:spellMeta(opts.sb?.spellDoc??item),mpow:opts.sb?.skill?sbMagicPower(opts.sb.skill):null};
    if(sb.mpow)item=sbSpellItem(item,sb.mpow);
  }else if(opts.sb?.skill){const mpow=sbMagicPower(opts.sb.skill);if(mpow)item=sbSpellItem(item,mpow);}
  const info=spellInfo(item),hasPower=powerOf(item.system,info),pt=hasPower?spellPt(item,info):null;
  info.resistanceRaw=item.system?.resist||info.resist;
  info.embeddedEffects=!!itemEffectTemplates(original).length;
  const audience=castAudience(isSb,item,hasPower,actor);
  const publishResult=isSb&&(!currentRollMode()||currentRollMode()==="publicroll");
  const concealTitle=isSb&&castIsWhisper({name:item.name,power:hasPower?item.system.power:null},actor.getFlag?.(SYS,"sbSpellGmOnly")??{});
  if(audience===null)return ui.notifications.warn("A blind cast needs manual GM resolution. Choose a non-blind mode to create an interactive card.");
  actorLocks.add(actor.uuid);
  let message=null;
  try{
    const r=await openCastWindow(actor,item,sb);if(!r)return;
    // Use fresh resource totals; a dialog may have been open while the actor changed.
    const liveStones=sb?[]:usableStones(actor.items);
    if(r.stoneIds.some(id=>!liveStones.some(s=>s.id===id)))return ui.notifications.warn("A selected Mako Stone changed. Reopen the cast dialog.");
    let livePool=null;
    if(sb){const raw=actor._source.system?.sb??{},parts=Array.isArray(raw.parts)?raw.parts:Object.values(raw.parts??{});livePool=sbPoolInfo(parts,actor.system.sbView?.parts??[],r.part);}
    const cost=finalCost(r), p=payPlan({cost,mp:livePool?livePool.mp:actor.system.mp?.value,mpMax:livePool?null:actor.system.mp?.max,spendMP:r.spendMP,stones:r.stoneIds.map(id=>liveStones.find(s=>s.id===id)),limit:sb?1:makoLimit(actor.system?._rules?.active)});
    if(p.short)ui.notifications.warn(`${actor.name}: ${shortLine(p)}`);
    const notes=[];if(r.targets>1)notes.push(`${r.targets} targets`);if(r.meta>1)notes.push(`metamagic ×${r.meta}`);if(r.surcharge||r.manualInfluence)notes.push(`+${r.surcharge} outside influence${r.manualInfluence?" (manual override)":""}`);if(r.adjust)notes.push(`${r.adjust>0?"+":""}${r.adjust} by hand`);if(r.rank)notes.push(`deity rank ${r.rank}`);if(r.hp)notes.push(`+ HP ${r.hp}`);if(livePool&&sb.pool.choices.length>1)notes.push(`paid by ${livePool.name}`);
    const mode=selectedSpellActivation(info.activation,r.activation),cast=mode.check?null:(await resolveSpellCheck(mode,0,()=>{throw Error("No roll expected");})).cast;
    info.description=await foundry.applications.ux.TextEditor.implementation.enrichHTML(info.description??"",{relativeTo:original instanceof foundry.abstract.Document?original:actor});
    const cb=Number(item.system?.checkbase)||0;
    const specialCasting=spellCastingBonus(original), finalCb=cb+specialCasting.reduce((sum,p)=>sum+p.value,0);
    const data={version:1,actorUuid:actor.uuid??`Actor.${actor.id}`,itemId:item.id,itemUuid:original.uuid??null,author:game.user.id,sceneId:scene(),stage:"paying",info:{...info,description:""},mode,cost,short:p.short,statBlock:isSb,publishResult,concealTitle,checkBase:finalCb,checkParts:[...checkPartsFor(actor,item,cb,{statBlock:isSb}),...specialCasting],cast,powerPt:pt,powerParts:pt?checkPartsFor(actor,item,pt[13],{power:true,statBlock:isSb}):[],criticalParts:pt?criticalPartsFor(actor,item,pt[1],info.heal):[],targets:[],casterOnly:casterOnly(info),casterPart:r.part??null,targetMax:spellTargetMode(info.target,info.range)==="single"?Math.max(1,Math.floor(Number(r.targets)||1)):50,damageMode:"individual",powerByTarget:{},chain:null};
    const costNote=`${cost} MP${notes.length?` (${notes.join(", ")})`:""}`;
    message=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:shell(info,{mode,pay:p,actorName:actor.name,costNote}),whisper:audience,flags:{[SYS]:{spellWorkflow:data}}});
    if(!message)throw Error("Chat card not created");
    if(sb)await takeSbPayment(actor,p,r);else await takePayment(actor,p);
    await setCard(message,{...data,stage:cast?"resolved":"posted"});
    return message;
  }catch(e){console.error("sw25 | spell post",e);if(message)await setCard(message,{...getCard(message),stage:"error",error:"Post/payment interrupted. Check resources before retrying."}).catch(()=>{});ui.notifications.warn("Cast preparation interrupted. Review current MP and stones.");}
  finally{actorLocks.delete(actor.uuid);}
}
async function postSpellRoll(message,actor,roll,label,body){
  const data=rollMessageData({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="sw25-spellcard"><b>${safe(label)}</b>${body??""}</div>`,rolls:[roll]},{mode:"publicroll"});data.whisper=whisperOf(message);delete data.blind;
  return ChatMessage.create(data);
}
// Only the chosen result (and automatic-success/failure category necessary for
// contests) is copied to a player-accessible message, never the die array,
// fixed Magic Power, formula, item snapshot, or MP pool.
export function publicSpellCheck(cast){
  if(!cast)return null;
  return {total:cast.total,automatic:!!cast.automatic,fumble:!!cast.fumble,natural:cast.natural===2||cast.natural===12?cast.natural:7};
}
const publicSpellName=c=>c.concealTitle?"Unknown spell":c.info.name;
async function publicSpellResult(message,actor,c,text){
  if(!c.publishResult)return;
  return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="sw25-spellcard"><b>${safe(publicSpellName(c))}</b><p>${safe(text)}</p></div>`,whisper:[]});
}
// A sanitized prompt is owned by the GM; target owners may post their own
// linked decision without needing the private mechanics card. All decisions
// are validated against the GM's frozen token/part list by linkedResistance.
async function syncPublicResistance(message,c,actor,targets){
  const mode=resistanceMode(c.info.resistanceRaw??c.info.resist);
  if(!c.publishResult||!actor.isOwner||!mode.required&&!mode.optional)return null;
  const publicCard={sceneId:c.sceneId,targets,cast:publicSpellCheck(c.cast),raw:c.info.resistanceRaw??c.info.resist};
  const content=`<div class="sw25-spellcard"><b>${safe(publicSpellName(c))} · Resistance</b><p>${publicCard.cast?.automatic?"No casting check":`Casting result: ${safe(publicCard.cast?.total)}`}</p><div class="sw25-public-resistance"></div></div>`;
  const old=c.resistancePromptId&&game.messages.get(c.resistancePromptId);
  if(old){await old.update({content,[`flags.${SYS}.publicResistance`]:publicCard});return old.id;}
  const posted=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content,whisper:[],flags:{[SYS]:{publicResistance:publicCard}}});
  return posted?.id??null;
}
export async function setSpellTargets(message,targets){
  const c=getCard(message),actor=c&&await cardActor(c);
  if(!c||!owns(message,actor)||c.stage!=="resolved"||castLocks.has(message.id)||powerStarted(c)||c.targets?.some(t=>linkedResistance(message,c,t)))return;
  if(!Array.isArray(targets)||targets.length>(c.targetMax??50)||targets.some(t=>!tokenForTarget({...c,sceneId:scene()},t)))return;
  castLocks.add(message.id);
  try{
    const next={...c,sceneId:scene(),targets};
    const id=await syncPublicResistance(message,next,actor,targets);
    await setCard(message,{...next,...(id?{resistancePromptId:id}:{})});
  }finally{castLocks.delete(message.id);}
}
export async function resolveCasting(message){
  let c=getCard(message);const a=c&&await cardActor(c);c=getCard(message);
  if(!c||c.stage!=="posted"||!c.mode.check||!owns(message,a)||castLocks.has(message.id))return;
  castLocks.add(message.id);
  try{
    await setCard(message,{...c,stage:"rolling"});
    const {cast,roll}=await resolveSpellCheck(c.mode,c.checkBase,f=>new Roll(f).evaluate());
    const dice=roll?.dice?.[0]?.results?.filter(d=>d.active!==false).map(d=>d.result)??[];
    const result={...cast,dice,natural:roll?.dice?.[0]?.total??dice.reduce((a,b)=>a+b,0),parts:c.checkParts};
    const next={...c,cast:result,stage:cast.fumble?"failed":"resolved"};
    await setCard(message,next);
    if(roll)await postSpellRoll(message,a,roll,`${c.info.name}: Casting ${result.total}${result.fumble?" · Fumble (+50 XP)":""}`,breakdownHTML(result));
    await publicSpellResult(message,a,next,result.fumble?"Casting failed (automatic failure).":`Casting result: ${result.total}`);
  }catch(e){await setCard(message,{...c,stage:"error",error:"Casting interrupted. Costs were paid; do not repeat."}).catch(()=>{});ui.notifications.warn(e.message);}
  finally{castLocks.delete(message.id);}
}
const sharedPower=c=>c.damageMode!=="individual"; // prior test cards use legacy shared field
const powerFor=(c,t)=>sharedPower(c)?{chain:c.chain,power:c.power}:c.powerByTarget?.[t.key]??{};
const powerStarted=c=>!!c.chain||Object.values(c.powerByTarget??{}).some(r=>r.chain);
const readyForPower=(c,targets)=>targets!==null&&(c.casterOnly||!!c.targets?.length);
const powerCompleted=(c,targets)=>!c.powerPt||targets.every(t=>{const p=powerFor(c,t);return p.chain&&!p.chain.pending&&p.power;});
export async function chooseSpellPowerMode(message,mode){
  let c=getCard(message);const a=c&&await cardActor(c);c=getCard(message);
  if(!c||castLocks.has(message.id)||c.stage!=="resolved"||!c.powerPt||!game.user.isGM||!owns(message,a)||powerStarted(c)||!["individual","shared"].includes(mode))return;
  await setCard(message,{...c,damageMode:mode});
}
export async function rollSpellPower(message,expectedStep=null,targetKey=null){
  let c=getCard(message);const a=c&&await cardActor(c);c=getCard(message);
  if(!c||c.stage!=="resolved"||!c.powerPt||!owns(message,a)||c.cast?.fumble||castLocks.has(message.id))return;
  const targets=spellTargets(message,c,a);
  if(!readyForPower(c,targets)||!targets.length)return ui.notifications.warn("Set eligible targets and complete resistance before rolling Power.");
  const shared=sharedPower(c),t=targets.find(t=>t.key===targetKey)??(targetKey==null?targets.find(t=>!powerFor(c,t).chain||powerFor(c,t).chain.pending):null);
  if(!t)return;
  const prior=powerFor(c,t);
  if(prior.chain&&!prior.chain.pending||expectedStep!=null&&expectedStep!==(prior.chain?.rolls?.length??0))return;
  castLocks.add(message.id);
  try{
    await setCard(message,{...c,stage:"rolling-power"});
    const pt=[...c.powerPt];
    if(!prior.chain&&(shared?targets.every(t=>t.outcome==="half"):t.outcome==="half"))pt[1]=Math.max(13,pt[1]);
    const {chain,roll,result}=prior.chain?await continuePowerChain(prior.chain):await startPowerChain("2d6",pt);
    const next=shared?{...c,chain,power:result}:{...c,powerByTarget:{...c.powerByTarget,[t.key]:{chain,power:result}}};
    await setCard(message,{...next,stage:"resolved"});
    const half=shared?targets.every(t=>t.outcome==="half"):t.outcome==="half";
    const shownTotal=half?Math.ceil(result.firstTotal/2):result.powerResult;
    await postSpellRoll(message,a,roll,`${c.info.name} · ${shared?"Shared (GM option)":t.name}: ${c.info.heal?"Healing":"Damage"} roll ${chain.rolls.length}${chain.pending?" · CRITICAL!":""}`,`<div>Table value: ${safe(result.powerRolls?.at(-1)?.value)} · ${half?"Resisted, half":"Running total"}: ${safe(shownTotal)}</div>`);
    if(!chain.pending){
      const eligible=shared?targets:[t];
      for(const target of eligible){const resisted=target.outcome==="half",amount=resisted?Math.ceil(result.firstTotal/2):result.powerResult;
        await publicSpellResult(message,a,c,`${target.name}: ${c.info.heal?"Healing":"Damage"} ${amount}${resisted?" (resisted, half)":""}`);}
    }
  }catch(e){await setCard(message,{...c,stage:"error",error:"Power roll interrupted; review the cast."}).catch(()=>{});ui.notifications.warn(e.message);}
  finally{castLocks.delete(message.id);}
}
const relevant=c=>!!(c.info.status||c.powerPt||c.info.embeddedEffects);
function spellTargets(message,c,a){
  if(c.casterOnly)return [{actor:a,part:sbParts(a).length>1?c.casterPart??0:null,outcome:"full",name:a.name,key:"caster"}];
  if(scene()!==c.sceneId||!Array.isArray(c.targets)||c.targets.length>Math.min(50,c.targetMax??50))return null;
  const out=[],seen=new Set();
  for(const t of c.targets??[]){
    const token=tokenForTarget(c,t), outcome=outcomeForTarget(message,c,t,c.info.resistanceRaw??c.info.resist,c.cast);
    if(!token||!outcome||outcome==="manual")return null;
    const parts=sbParts(token.actor);if(parts.length>1&&(!Number.isInteger(t.part)||!parts[t.part]))return null;
    const key=(token.actor.uuid??token.actor.id)+":"+(t.part??"actor");
    if(seen.has(key))continue;seen.add(key);
    if(outcome!=="skip")out.push({actor:token.actor,part:t.part,outcome,name:t.name+(parts.length>1?` (${parts[t.part]?.name??"Part"})`:""),key:t.tokenId+":"+(t.part??"actor")});
  }
  return out;
}
export async function applySpell(message,{remote=false,userId=null}={}){
  let c=getCard(message);const a=c&&await cardActor(c);c=getCard(message);
  if(!c||c.stage!=="resolved"||c.cast?.fumble||!relevant(c)||!a||castLocks.has(message.id))return;
  if(remote){
    const requester=game.users.get(userId),author=game.users.get(c.author);
    if(!game.user.isGM||!requester||!author||authorId(message)!==c.author||!requester.isGM&&requester.id!==c.author||!author.isGM&&!a.testUserPermission(author,"OWNER")||!requester.isGM&&!a.testUserPermission(requester,"OWNER"))return;
  }else if(!owns(message,a))return;
  const targets=spellTargets(message,c,a);
  if(!readyForPower(c,targets))return ui.notifications.warn("Set eligible targets and resolve all required resistance first.");
  if(!powerCompleted(c,targets))return ui.notifications.warn("Complete the Power roll for each affected target first.");
  if(!remote&&targets.some(t=>!t.actor.isOwner)){
    if(!game.users.activeGM)return ui.notifications.warn("A GM must be connected to apply effects to non-owned targets.");
    game.socket.emit("system.sw25-ce",{method:"spellWorkflowApply",messageId:message.id,userId:game.user.id,sceneId:c.sceneId});return ui.notifications.info("Application requested from GM.");
  }
  if(targets.some(t=>!t.actor.isOwner))return ui.notifications.warn("Target unavailable to the GM.");
  // Verify current item identity before deriving embedded effect templates from it.
  const item=await cardItem(c,a);
  if(!item||item.type!=="spell")return ui.notifications.warn("Original spell missing; apply its effects manually.");
  const verifiedInfo=spellInfo(item);
  if(remote&&JSON.stringify(verifiedInfo.status)!==JSON.stringify(c.info.status))return ui.notifications.warn("Spell effect changed; adjudicate manually.");
  if(getCard(message)?.stage!=="resolved"||castLocks.has(message.id)||JSON.stringify(getCard(message))!==JSON.stringify(c))return;
  castLocks.add(message.id);
  const names=[],hits=[];
  try{
    await setCard(message,{...c,stage:"applying"});
    for(const t of targets){
      const parts=sbParts(t.actor),part=parts.length?Number.isInteger(t.part)&&parts[t.part]?t.part:0:null;
      const power=powerFor(c,t).power;
      if(power?.fumble)continue; // only this target (all, if GM chose a shared roll).
      const amount=power?t.outcome==="half"?Math.ceil((power.firstTotal??power.powerResult)/2):power.powerResult:0;
      if(power&&amount>0){
        const d=damageForPart(t.actor,amount,c.info.heal?"heal":"magic",part);
        const result=await applyHitsToActor(t.actor,[{part,amount:d.amount,heal:d.heal}]);
        hits.push(...result.results);
      }
      // A resisted Half effect only gets reduced power damage; do not also
      // apply a full ancillary status. Temporary resistance lasts one round.
      if(t.outcome!=="half"&&c.info.status){
        const status={...(remote?verifiedInfo.status:c.info.status),...(t.outcome==="temporary"?{rounds:1}:{}),origin:c.info.origin,spell:c.info.name};
        await applyStatusToActors([t.actor],status,{quiet:true,part});
      }
      if(t.outcome!=="half"&&c.info.embeddedEffects){
        const templates=itemEffectTemplates(item).map(e=>t.outcome==="temporary"?{...e,duration:{units:"rounds",value:1,expiry:"turnStart"}}:e);
        await applyItemEffectCopies([t.actor],templates,{actorName:a.name,actorUuid:a.uuid,itemUuid:item.uuid,...currentEffectClock(),statblockPart:part});
      }
      names.push(t.name);
    }
    await setCard(message,{...c,stage:"applied",applied:names});
    // Private cast contents never become public through an application summary.
    if(hits.length&&(!whisperOf(message).length||c.publishResult))await postApplyResults(c.info.heal?"heal":"magic",hits,targets.map(t=>t.actor));
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:a}),content:`<div class="sw25-spelldmg">${safe(c.info.name)} applied to ${safe(names.join(", ")||"no targets (all resisted)")}</div>`,whisper:whisperOf(message)});
    if(c.publishResult)await publicSpellResult(message,a,c,`Applied to ${names.join(", ")||"no targets (all resisted)"}.`);
  }catch(e){await setCard(message,{...c,stage:"error",error:"Application interrupted after "+(names.join(", ")||"no confirmed target")+". Check target effects before retrying."}).catch(()=>{});ui.notifications.warn(e.message);}
  finally{castLocks.delete(message.id);}
}
export async function handleSpellWorkflowSocket(data){
  const m=game.messages.get(data?.messageId),c=getCard(m);
  if(!game.user.isGM||!c||(!c.casterOnly&&data.sceneId!==scene()))return;
  await applySpell(m,{remote:true,userId:data.userId});
}
async function renderWorkflow(message,root){
  const c=getCard(message),box=root.querySelector(".sw25-spell-workflow");if(!c||!box||message.isContentVisible===false||message.blind)return;
  const actor=await cardActor(c);if(!actor){box.textContent="Caster unavailable.";return;}
  const can=owns(message,actor),cast=c.cast;
  if(["paying","rolling","rolling-power","applying"].includes(c.stage)){box.textContent="Processing… do not repeat.";return;}
  if(c.stage==="error"){box.textContent=c.error??"Manual review required.";return;}
  box.innerHTML=`<h4>1 · Cast posted</h4><small>${safe(c.mode.label)} · ${c.mode.check?"Casting check required":"Automatic · no casting check"}</small><h4>2 · Casting</h4>`;
  if(c.stage==="posted"){
    box.insertAdjacentHTML("beforeend",can?'<button type="button" data-sw-cast-roll>Roll Casting</button>':"<small>The caster rolls first.</small>");
    box.querySelector("[data-sw-cast-roll]")?.addEventListener("click",()=>resolveCasting(message));return;
  }
  box.insertAdjacentHTML("beforeend",`<b>${cast?.automatic?"Success Value 0 (no check)":`Success Value ${safe(cast?.total)}`}</b>${cast?.note?`<small> · ${safe(cast.note)}</small>`:""}${cast&&!cast.automatic?breakdownHTML(cast):""}`);
  if(c.stage==="failed"||cast?.fumble){box.insertAdjacentHTML("beforeend","<p>Automatic failure · +50 XP. Costs spent; no effect.</p>");return;}
  if(c.stage==="applied"){box.insertAdjacentHTML("beforeend",`<h4>Applied</h4><small>${safe(c.applied?.join(", ")||"No targets (all resisted)")}. No repeat application.</small>`);return;}
  if(c.info.deferredBullet){box.insertAdjacentHTML("beforeend","<p>Bullet prepared. Resolve the gun attack before damage.</p>");return;}
  const targetUI=relevant(c)||resistanceMode(c.info.resistanceRaw??c.info.resist).required||resistanceMode(c.info.resistanceRaw??c.info.resist).optional;
  if(!c.casterOnly&&targetUI){
    const section=document.createElement("section");box.append(section);
    renderResistancePanel(section,message,c,{raw:c.info.resistanceRaw??c.info.resist,cast,canEdit:can&&!powerStarted(c),max:c.targetMax,updateTargets:async targets=>{
      const live=getCard(message);if(live.stage!=="resolved"||castLocks.has(message.id)||powerStarted(live)||live.targets?.some(t=>linkedResistance(message,live,t)))return;
      await setSpellTargets(message,targets);
    }});
  }else if(c.casterOnly)box.insertAdjacentHTML("beforeend","<p>Target: caster only.</p>");
  if(c.powerPt){
    box.insertAdjacentHTML("beforeend",`<h4>3 · ${c.info.heal?"Healing":"Damage"}</h4>`);
    const targets=spellTargets(message,c,actor);
    if(!readyForPower(c,targets)){box.insertAdjacentHTML("beforeend","<small>Lock eligible targets and complete their resistance decisions before rolling Power.</small>");return;}
    if(!targets.length)box.insertAdjacentHTML("beforeend","<small>All targets resisted. No Power roll required.</small>");
    else{
      const shared=sharedPower(c);
      box.insertAdjacentHTML("beforeend",`<p><b>${shared?"Shared Power roll (GM option, Core I p. 170)":"Individual Power roll per target (Core I p. 170)"}</b></p>`);
      if(can&&game.user.isGM&&targets.length>1&&!powerStarted(c)){
        const switchButton=document.createElement("button");switchButton.type="button";
        switchButton.textContent=shared?"Use individual rolls":"Use one shared roll (GM option)";
        switchButton.addEventListener("click",()=>chooseSpellPowerMode(message,shared?"individual":"shared"));box.append(switchButton);
      }
      for(const t of (shared?[targets[0]]:targets)){
        const line=document.createElement("section"),p=powerFor(c,t),half=shared?targets.every(t=>t.outcome==="half"):t.outcome==="half";
        line.className="sw25-spell-power-target";
        line.innerHTML=`<strong>${safe(shared?"Shared roll":t.name)}${half?" · resisted (half, no criticals)":""}</strong>`;
        if(!p.chain){if(can)line.insertAdjacentHTML("beforeend",`<button type="button" data-sw-spell-power>Roll ${c.info.heal?"Healing":"Damage"}</button>`);}
        else{
          line.insertAdjacentHTML("beforeend",powerChainHTML(p.chain,{button:can}));
          if(p.power?.fumble)line.insertAdjacentHTML("beforeend","<p>Power roll fumble · +50 XP. No effect for this roll.</p>");
          else if(p.power)line.insertAdjacentHTML("beforeend",`<p><strong>${p.chain.pending?"Running":"Final"} total: ${safe(half?Math.ceil(p.power.firstTotal/2):p.power.powerResult)}</strong>${p.chain.pending?" (not yet final)":""}${shared&&!half&&targets.some(t=>t.outcome==="half")?` · resisted: ${safe(Math.ceil(p.power.firstTotal/2))} (first roll only)`:""}</p>`);
          if(c.powerParts?.length||c.criticalParts?.length)line.insertAdjacentHTML("beforeend",`<details><summary>Power modifiers &amp; critical threshold</summary>${(c.powerParts??[]).map(p=>`<div>${safe(p.label)}: ${p.value>=0?"+":""}${safe(p.value)}</div>`).join("")}<b>Critical threshold ${safe(p.chain.critThreshold)}${p.chain.critThreshold>12?" (no critical)":"+"}</b>${(c.criticalParts??[]).map(p=>`<div>${safe(p.label)}: ${safe(p.value)}</div>`).join("")}${half?"<div>Successful resistance: no criticals</div>":""}</details>`);
        }
        line.querySelector("[data-sw-spell-power],.sw25-chain-next")?.addEventListener("click",()=>rollSpellPower(message,p.chain?.rolls?.length??0,t.key));
        box.append(line);
      }
      if(!powerCompleted(c,targets))return;
    }
  }
  if(relevant(c)){
    const picks=spellTargets(message,c,actor),ready=picks!==null&&(c.casterOnly||c.targets?.length);
    box.insertAdjacentHTML("beforeend",can&&ready?'<button type="button" data-sw-spell-apply>Apply Results</button>':"<small>Complete required target decisions before applying.</small>");
    box.querySelector("[data-sw-spell-apply]")?.addEventListener("click",()=>applySpell(message));
  }else box.insertAdjacentHTML("beforeend","<p>No automated effect configured. Resolve the listed effect manually.</p>");
}
/** Apply Effect: add the status (ActiveEffect with statuses[id]) to the live targets; GM handles tokens you don't own. */
export async function applyStatusToTargets(st) {
  const tokens = resolveTargetTokensOrWarn().filter((t) => t.actor);
  if (!tokens.length) return;
  const mine = tokens.filter((t) => t.actor.isOwner); const remote = tokens.filter((t) => !t.actor.isOwner);
  if (remote.length) {
    if (!game.users.some((u) => u.isGM && u.active)) ui.notifications.warn("No GM is connected to add effects to tokens you don't own.");
    else game.socket.emit("system.sw25-ce", { method: "applyStatus", status: st, targetTokens: remote.map((t) => t.id) });
  }
  if (mine.length) return applyStatusToActors(mine.map((t) => t.actor), st);
}
export async function applyStatusToTokenIds(ids, st) {
  const actors = (ids ?? []).map((id) => canvas.tokens.get(id)?.actor).filter(Boolean);
  if (actors.length) return applyStatusToActors(actors, st);
}
async function applyStatusToActors(actors, st, {quiet=false,part=null}={}) {
  if (!st || !(st.id || st.label)) return;
  const cond = conditionFor(st.id) ?? conditionFor(st.label);
  const eff = { ...st, label: st.label || (cond ? game.i18n.localize(`SW25.Condition.${cond.id}.Name`) : st.id) };
  // Resistance modifiers and whole-character Stun are global, not per-part.
  const global=st.id==="stun" || (!!st.changes?.length&&st.changes.every(c=>["fortitude","willpower","system.effect.vitres","system.effect.mndres"].includes(c.key)));
  if(global)part=null;
  const data = effectData(eff, { spell: st.spell ?? "", origin: st.origin || null, combat: game.combat?.started ? game.combat : null, worldTime:game.time?.worldTime??null,part });
  for (const a of new Map(actors.map(a=>[a.uuid??a.id,a])).values()) {
    // Same source and same effect refresh its timer instead of stacking an accidental second apply.
    const scope=e=>e.flags["sw25-ce"].spellEffect.part??(sbParts(a).length===1?0:null);
    const verified=data.flags["sw25-ce"].spellEffect.verified;
    const matches=Array.from(a.effects??[]).filter(e=>{
      const meta=e.flags?.["sw25-ce"]?.spellEffect;
      return !!meta&&e.name===data.name&&((verified&&meta.spell===data.flags["sw25-ce"].spellEffect.spell)||(data.origin&&e.origin===data.origin))&&(global||scope(e)===scope(data));
    });
    const existing=matches[0]??null;
    // Same named audited spell does not stack across casters; clean up only
    // previous copies of this spell in the identical scope.
    if(matches.length>1)await a.deleteEmbeddedDocuments("ActiveEffect",matches.slice(1).map(e=>e.id));
    if(existing)await a.updateEmbeddedDocuments("ActiveEffect",[{...foundry.utils.deepClone(data),_id:existing.id}]);
    else await a.createEmbeddedDocuments("ActiveEffect",[foundry.utils.deepClone(data)]);
  }
  if(quiet)return;
  const esc = foundry.utils.escapeHTML;
  return ChatMessage.create({ content: `<div class="sw25-spelldmg"><b>${st.buff ? "Buff" : "Effect"} applied: ${esc(data.name)}</b>${eff.rounds ? ` (${eff.rounds} rounds)` : ""}<br>${actors.map((a) => esc(a.name)).join(", ")}</div>` });
}

export function registerSpellCards() {
  registerResistanceRefresh();
  Hooks.on("createChatMessage",m=>{
    const id=m.flags?.[SYS]?.targetResistance?.cardId;if(!id)return;
    for(const parent of game.messages.contents??[])if(parent.isContentVisible!==false&&getCard(parent)?.resistancePromptId===id)ui.chat?.updateMessage?.(parent);
  });
  globalThis.Handlebars?.registerHelper("sw25SpellRow", (item) => rowData(item ?? {}));
  Hooks.on("renderChatMessageHTML", (_msg, el) => {
    el=el?.[0]??el;
    renderWorkflow(_msg,el).catch(e=>console.warn("sw25 | spell card render",e));
    const prompt=_msg.flags?.[SYS]?.publicResistance,box=el.querySelector(".sw25-public-resistance");
    if(prompt&&box&&_msg.isContentVisible!==false)renderResistancePanel(box,_msg,prompt,{raw:prompt.raw,cast:prompt.cast,canEdit:false});
    el.querySelectorAll?.("[data-sw25-status]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.preventDefault();
      let st = null; try { st = JSON.parse(b.dataset.sw25Effect || "null"); } catch { st = null; }
      applyStatusToTargets(st ?? { id: b.dataset.sw25Status, label: b.dataset.label, rounds: Number(b.dataset.rounds) || 0 });
    }));
  });
}
