/** Human Sword's Grace/Change Fate daily tracker. The original checkbox did
 * not transform dice; keep the manual adjudication explicit rather than
 * claiming a retroactive roll or damage-chain rewrite happened. */
const SYS="sw25-ce";
const day=t=>Math.floor((Number(t)||0)/86400);
const clean=x=>String(x??"").toLowerCase().trim();
export function hasChangeFate(actor){
  if(actor?.type!=="character")return false;
  const race=clean(actor.system?.race);
  return race==="human"||[...(actor.items??[])].some(i=>i.type==="race"&&clean(i.name)==="human"||i.type==="raceability"&&/\bchange fate\b/i.test(i.name??"")&&(!i.system?.minlevel||Number(i.system.minlevel)<=Number(actor.system?.attributes?.advlevel?.value)));
}
export function changeFateAvailable(actor,worldTime=globalThis.game?.time?.worldTime??0){
  if(!hasChangeFate(actor))return false;
  const used=actor.flags?.[SYS]?.changeFateDay;
  return typeof used==="number"?used!==day(worldTime):actor.system?.attributes?.grace!==false;
}
export async function markChangeFateUsed(actor,worldTime=globalThis.game?.time?.worldTime??0){
  if(!actor?.isOwner||!changeFateAvailable(actor,worldTime))return false;
  await actor.update({"system.attributes.grace":false,[`flags.${SYS}.changeFateDay`]:day(worldTime)});return true;
}
export async function restoreChangeFate(actor){
  if(!actor?.isOwner||!hasChangeFate(actor))return false;
  await actor.update({"system.attributes.grace":true,[`flags.${SYS}.-=changeFateDay`]:null});return true;
}
export function registerChangeFate(){
  globalThis.Handlebars?.registerHelper("sw25HasChangeFate",hasChangeFate);
  globalThis.Handlebars?.registerHelper("sw25ChangeFateAvailable",a=>changeFateAvailable(a));
  globalThis.Hooks?.on("renderActorSheet",(app,html)=>{
    const root=html?.[0]??html,a=app.actor,b=root?.querySelector?.("[data-sw25-change-fate]");
    if(!b||!a?.isOwner)return;
    b.addEventListener("click",async ev=>{
      ev.preventDefault();ev.stopPropagation();b.disabled=true;
      try{
        if(changeFateAvailable(a)){
          const confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:"Mark Change Fate used?"},content:"<p>Flip both dice to their opposite faces (1↔6, 2↔5, 3↔4). Apply the result manually, including the race's level-based enhancement when eligible. This button records the daily use; it does not alter a posted dice roll.</p>",rejectClose:false}).catch(()=>false);
          if(confirmed)await markChangeFateUsed(a);
        }else{
          const confirmed=await foundry.applications.api.DialogV2.confirm({window:{title:"Restore Change Fate?"},content:"<p>Restore the daily use manually for a GM correction or a new day not represented by the world clock?</p>",rejectClose:false}).catch(()=>false);
          if(confirmed)await restoreChangeFate(a);
        }
      }finally{b.disabled=false;}
    });
  });
}
