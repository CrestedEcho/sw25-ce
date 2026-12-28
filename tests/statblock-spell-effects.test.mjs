import {test} from "node:test";
import assert from "node:assert/strict";
import {prepareStatBlock} from "../module/rules/statblock.mjs";
import {effectData} from "../module/rules/spell-card.mjs";
import {applyTechniqueStats} from "../module/rules/technique-effects.mjs";
import {effectCopyPlan} from "../module/rules/item-effect-transfer.mjs";
const part=(name)=>({name,accuracy:{value:4},evasion:{value:2},damage:"2d+1",defense:3,hp:20,mp:10});
const sight={label:"Targeting Sight",buff:true,rounds:1,changes:[{key:"accuracy",value:1}]};
test("selected-part structured spell modifies only the intended section with actual fixed/dice values",()=>{
 const raw={parts:[part("Head"),part("Wing")]};
 const e=effectData(sight,{part:1});
 const view=applyTechniqueStats(prepareStatBlock(raw),[e]);
 assert.deepEqual(view.parts.map(p=>p.accuracy.value),[4,5]);
 assert.deepEqual(view.parts.map(p=>p.accuracy.fixed),[11,12]);
 assert.equal(raw.parts[1].accuracy.value,4);
 assert.equal(e.flags["sw25-ce"].spellEffect.part,1);
});
test("single-part legacy spell effect works, unscoped multipart does not guess; disabled suppressed and locked are respected",()=>{
 const e=effectData(sight);
 assert.equal(applyTechniqueStats(prepareStatBlock({parts:[part("Body")]}),[e]).parts[0].accuracy.value,5);
 assert.deepEqual(applyTechniqueStats(prepareStatBlock({parts:[part("A"),part("B")]}),[e]).parts.map(p=>p.accuracy.value),[4,4]);
 assert.equal(applyTechniqueStats(prepareStatBlock({parts:[part("Body")]}),[{...e,disabled:true},{...e,isSuppressed:true}]).parts[0].accuracy.value,4);
 const locked=prepareStatBlock({parts:[part("Body")],overrides:{"parts.0.accuracy.value":{locked:true,value:8}}});
 assert.equal(applyTechniqueStats(locked,[e]).parts[0].accuracy.value,8);
});
test("an embedded spell effect copy is scoped and refreshes independently per section",()=>{
 const t={_id:"abc",name:"Gleam",system:{changes:[{key:"system.attributes.efhitmod",type:"add",value:"2"}]}};
 const a=effectCopyPlan([], [t],{itemUuid:"Actor.x.Item.y",statblockPart:0}).creates[0];
 const plans=effectCopyPlan([{...a,id:"existing"}],[t],{itemUuid:"Actor.x.Item.y",statblockPart:1});
 assert.equal(plans.updates.length,0);assert.equal(plans.creates.length,1);
 const other=plans.creates[0];
 const view=applyTechniqueStats(prepareStatBlock({parts:[part("A"),part("B")]}),[a,other]);
 assert.deepEqual(view.parts.map(p=>p.accuracy.value),[6,6]);
 assert.equal(effectCopyPlan([{...a,id:"existing"}],[t],{itemUuid:"Actor.x.Item.y",statblockPart:0}).updates.length,1);
});
