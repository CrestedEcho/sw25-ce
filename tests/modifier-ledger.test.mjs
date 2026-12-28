import {test} from "node:test";
import assert from "node:assert/strict";
import {describeChange,modifierRows,manualEffectData,durationText} from "../module/rules/modifier-ledger.mjs";
test("manual modifiers write supported AE keys and native timing without touching base stat fields",()=>{
  const actor={uuid:"Actor.a"};
  const effect=manualEffectData(actor,{name:"Fog",key:"system.attributes.efhitmod",value:-2,rounds:3},{id:"battle",started:true,round:4,turn:0},100);
  assert.deepEqual(effect.system.changes,[{key:"system.attributes.efhitmod",value:"-2",priority:20,type:"add"}]);
  assert.equal(effect.duration.units,"rounds");assert.equal(effect.duration.value,3);assert.equal(effect.start.round,4);
  assert.equal(effect.flags["sw25-ce"].manualModifier,true);
  assert.equal(manualEffectData(actor,{name:"Fog",key:"system.attributes.efhitmod",value:1,rounds:0}).duration.value,null);
  assert.throws(()=>manualEffectData(actor,{name:"Fog",key:"system.hp.value",value:1}));
  assert.throws(()=>manualEffectData(actor,{name:"Fog",key:"system.attributes.efhitmod",value:""}));
});
test("rows expose sources, native changes, disabled state and legacy adjustments",()=>{
  const e={id:"e",name:"Morale",parent:{uuid:"Actor.a"},flags:{sw25:{sourceName:"Bard"}},system:{changes:[{key:"system.attributes.efhitmod",type:"add",value:"1"}]},duration:{label:"2 rounds"}};
  const d={id:"d",name:"Fog",disabled:true,parent:{uuid:"Actor.a"},changes:[{key:"system.attributes.efdodgemod",mode:2,value:-2}]};
  const actor={uuid:"Actor.a",name:"Hero",system:{attributes:{hitmod:2},overrides:{hp_max:{mod:3,locked:true,value:20}}},flags:{"sw25-ce":{modWhy:{hitmod:"Blessing"}}},allApplicableEffects:function*(){yield e;yield d;}};
  const rows=modifierRows(actor);
  assert.equal(rows[0].source,"Bard");assert.equal(rows[0].duration,"2 rounds");
  assert.deepEqual(rows[0].changes,[{label:"Accuracy",value:"+1"}]);
  assert.equal(rows[1].state,"Disabled");assert.deepEqual(rows[1].changes,[{label:"Evasion",value:"-2"}]);
  assert.equal(rows[2].source,"Blessing");assert.equal(rows[2].changes[0].value,"+2");
  assert.deepEqual(rows[3].changes,[{label:"Maximum HP (misc.)",value:"+3"},{label:"Maximum HP (locked)",value:"Set 20"}]);
  assert.deepEqual(describeChange({key:"system.attributes.efhitmod",type:"subtract",value:2}),{label:"Accuracy",value:"-2"});
  assert.equal(describeChange({key:"system.attributes.efhitmod",mode:5,value:4}).value,"Set 4");
});
