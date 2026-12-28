/** Standalone stat-block checks and damage. Public chat receives only the
 * intentionally selected result; a real dice roll and its formula belong to
 * the GM's private roll message. Explicit private roll modes stay private.
 */
import { currentRollMode, rollMessageData, rollModeFields } from "./dice-fx.mjs";
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
export async function postStatblockResult(actor,{label,formula,fixed,mode}){
  if(!game.user.isGM&&!actor?.isOwner)return;
  const rollMode=currentRollMode()||"publicroll",speaker=ChatMessage.getSpeaker({actor});
  const gmIds=Array.from(game.users??[]).filter(u=>u.isGM).map(u=>u.id);
  const audience=rollModeFields(rollMode,{selfId:game.user.id,gmIds});
  const render=(total)=>`<div class="sw25-sbcheck"><b>${esc(label)}</b>: <b>${esc(total)}</b></div>`;
  if(mode==="fixed")return ChatMessage.create({speaker,content:render(fixed),...audience});
  const r=await new Roll(formula).evaluate();
  const detail=rollMessageData({speaker,flavor:esc(label),rolls:[r],content:render(r.total)},{mode:rollMode==="publicroll"?"gmroll":rollMode});
  if(rollMode==="publicroll"){
    await ChatMessage.create({...detail,whisper:[...new Set([game.user.id,...gmIds])],blind:false});
    return ChatMessage.create({speaker,content:render(r.total),whisper:[]});
  }
  return ChatMessage.create(detail);
}
