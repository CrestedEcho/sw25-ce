/** Core I pp. 251–254: two distinct weapons, 1H (not 1H#), each required STR <=20.
 * The penalty applies only when choosing to make both attacks. Dual Technique removes it.
 * Ownership and actual feat slot eligibility are checked from the actor's owned Item records.
 */
import { classTotals } from "./character-rules.mjs";
const slug=i=>String(i?.flags?.["sw25-ce"]?.slug??i?.name??"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
function activeFeat(items,name,adv){
  return Array.from(items??[]).some(i=>i.type==="combatability"&&slug(i)===name&&["slot","auto"].includes(i.system?.featSource)&&(!Number(i.system?.featLevel)||Number(i.system.featLevel)<=adv));
}
const weaponOk=i=>i?.type==="weapon"&&i.system?.equip===true&&String(i.system?.usage??"").trim().toUpperCase()==="1H"&&i.system?.reqstr!=null&&i.system.reqstr!==""&&Number.isFinite(Number(i.system.reqstr))&&Number(i.system.reqstr)<=20;
export function dualWieldPlan(actor, itemId){
  const items=actor?.items;
  const {advLevel}=classTotals(items);
  if(!activeFeat(items,"dual-wielding",advLevel))return null;
  const slots=actor.system?.equipSlots??{};
  const main=items.get?.(slots.mainHand)??Array.from(items??[]).find(i=>(i.id??i._id)===slots.mainHand);
  const off=items.get?.(slots.offHand)??Array.from(items??[]).find(i=>(i.id??i._id)===slots.offHand);
  const id=i=>i?.id??i?._id;
  if(!weaponOk(main)||!weaponOk(off)||id(main)===id(off)||![id(main),id(off)].includes(itemId))return null;
  const next=id(main)===itemId?off:main;
  return {nextItemId:id(next),nextName:next.name,penalty:activeFeat(items,"dual-technique",advLevel)&&advLevel>=5?0:-2,twin:activeFeat(items,"twin-strike",advLevel)};
}
