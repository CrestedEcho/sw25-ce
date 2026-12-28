import test from "node:test";
import assert from "node:assert/strict";
import {effectData,spellTargetMode} from "../module/rules/spell-card.mjs";
import {spellCastingBonus} from "../module/rules/spell-activation.mjs";
import {applyTechniqueStats} from "../module/rules/technique-effects.mjs";
import {activeStun,stunnedEvasionResult} from "../module/rules/stunned-evasion.mjs";
import {contest,natural,checkRollHTML} from "../module/rules/attack-card.mjs";
test("verified resistance effects use actual PC and monster resistance paths",()=>{
  const e=effectData({label:"Counter Magic",rounds:18,buff:true,changes:[{key:"willpower",value:2}]});
  assert.equal(e.changes[0].key,"system.effect.mndres");
  const v={parts:[{},{}],willpower:{value:3,fixed:10}};
  applyTechniqueStats(v,[e]);assert.deepEqual(v.willpower,{value:5,fixed:12});
  assert.equal(spellTargetMode("1 entire character","2 (30m) / Target"),"single");
});
test("casting bonus is explicit and separate from damage",()=>{
  assert.deepEqual(spellCastingBonus({name:"Stun",flags:{"sw25-ce":{effectAudit:{castingCheckBonus:2}}}}),[{label:"Stun — casting modifier",value:2}]);
  assert.deepEqual(spellCastingBonus({name:"Stun"}),[]);
});
test("Stun forced failure is not a fumble dice roll",()=>{
  const e={id:"s",statuses:new Set(["stun"])};
  assert.equal(activeStun({effects:[e]}),e);
  assert.equal(activeStun({effects:[{...e,disabled:true}]}),null);
  assert.equal(activeStun({effects:[{...e,duration:{expired:true}}]}),null);
  const r=stunnedEvasionResult();
  assert.equal(r.natural,null);assert.equal(r.dice.length,0);
  assert.equal(natural(r),"auto-fail");
  assert.equal(contest({natural:3,total:3},r).result,"hit");
  assert.equal(contest({natural:2,total:2},r).result,"miss");
  assert.match(checkRollHTML({kind:"evasion",roll:r}),/no dice; no fumble XP/);
});
