import test from "node:test";
import assert from "node:assert/strict";
import {itemEffectCopy,applyItemEffectCopies} from "../module/rules/item-effect-transfer.mjs";
import {carryAppliedEffectsAfterCombat,expireAppliedEffectsAtTime,expireAppliedEffectsAfterRest} from "../module/rules/conditions.mjs";
import {effectData} from "../module/rules/spell-card.mjs";

const SYS="sw25-ce";
const itemUuid="Actor.a.Item.potion";
const template={_id:"buff",name:"QA rounds AE",origin:null,transfer:true,
  duration:{units:"rounds",value:6,expiry:"turnStart",expired:false},start:null,
  system:{changes:[{key:"system.attributes.efppmod",type:"add",value:2,phase:"initial",priority:null}]},
  flags:{"status-effects-rings":{label:"QA buff",color:"#123456"},custom:{keep:true}}};
const combat={started:true,id:"c",round:1,turn:0,combatant:{id:"ca",initiative:19}};
const source={itemUuid,actorName:"A",actorUuid:"Actor.a",combat,worldTime:9162};
class Effects extends Map {
  [Symbol.iterator](){return this.values();}
  filter(fn){return [...this.values()].filter(fn);}
}
function fixture(){
  const effects=new Effects();let seq=0;
  const actor={id:"a",uuid:"Actor.a",name:"A",effects,
    async createEmbeddedDocuments(type,rows){assert.equal(type,"ActiveEffect");return rows.map(row=>{const id=String(++seq),raw=structuredClone(row);const e={id,name:raw.name,flags:raw.flags,origin:raw.origin,_source:raw};effects.set(id,e);return e;});},
    async updateEmbeddedDocuments(type,rows){assert.equal(type,"ActiveEffect");for(const {_id,...patch} of rows){const e=effects.get(_id);assert.ok(e);Object.assign(e._source,structuredClone(patch));Object.assign(e,{name:e._source.name,flags:e._source.flags,origin:e._source.origin});}},
    async deleteEmbeddedDocuments(type,ids){assert.equal(type,"ActiveEffect");for(const id of ids)effects.delete(id);}
  };
  globalThis.game={user:{id:"gm",isGM:true},users:{activeGM:{id:"gm"}},actors:[actor],time:{worldTime:9162}};
  globalThis.canvas={tokens:{placeables:[]}};
  globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:structuredClone}};
  globalThis.ChatMessage={getWhisperRecipients:()=>[],create:async()=>{}};
  return actor;
}
test("Hermes v14 regression: reuse the effect, restart native round 2, convert at combat end and expire",async()=>{
  const a=fixture();
  const before=JSON.stringify(template);
  await applyItemEffectCopies([a],[template,{...template,_id:"control",name:"QA control",duration:{...template.duration,value:3}}],source);
  const initial=a.effects.get("1");
  assert.equal(initial._source.start.round,1);
  await applyItemEffectCopies([a],[template],{...source,combat:{...combat,round:2}});
  assert.equal(a.effects.size,2);
  const e=a.effects.get("1");
  assert.equal(e,initial);assert.deepEqual(e._source.start,{time:9162,combat:"c",combatant:"ca",initiative:19,round:2,turn:0});
  assert.equal(e._source.duration.value,6);assert.equal(e._source.duration.expired,false);
  assert.equal(e.origin,itemUuid);assert.deepEqual(e.flags["status-effects-rings"],template.flags["status-effects-rings"]);
  assert.deepEqual(e.flags.custom,template.flags.custom);assert.equal(JSON.stringify(template),before);
  await carryAppliedEffectsAfterCombat({...combat,round:2,combatants:[{actor:a}]});
  assert.equal(e._source.duration.units,"seconds");assert.equal(e._source.duration.value,60);
  assert.equal(e._source.start.combat,null);assert.equal(e._source.start.time,9162);
  assert.equal(a.effects.get("2")._source.duration.value,20);
  await expireAppliedEffectsAtTime(9182);assert.equal(a.effects.size,1);
  await expireAppliedEffectsAtTime(9221);assert.equal(a.effects.size,1);
  await expireAppliedEffectsAtTime(9223);assert.equal(a.effects.size,0);
});
test("outside combat round template becomes native seconds with fresh start; stale rest and expired state reset",()=>{
  const data=itemEffectCopy({...template,duration:{...template.duration,expired:true},flags:{...template.flags,[SYS]:{appliedRestThrough:99999}},start:{time:21,combat:"old"}},{...source,combat:null});
  assert.deepEqual(data.duration,{units:"seconds",value:60,expiry:"turnStart",expired:false});
  assert.deepEqual(data.start,{time:9162,combat:null,combatant:null,initiative:null,round:null,turn:null});
  assert.equal(data.flags[SYS].appliedRestThrough,null);
});
test("spell effect uses native start/duration on apply, including refreshed round and world clock",()=>{
  const e=effectData({label:"Defence",rounds:3,changes:[]},{origin:itemUuid,combat:{...combat,round:2},worldTime:9162});
  assert.equal(e.start.round,2);assert.equal(e.start.combatant,"ca");assert.equal(e.duration.units,"rounds");assert.equal(e.duration.value,3);
  const out=effectData({label:"Defence",rounds:3,changes:[]},{origin:itemUuid,worldTime:9162});
  assert.equal(out.start.time,9162);assert.equal(out.duration.units,"seconds");assert.equal(out.duration.value,30);
});
test("rest uses raw native time units; untouched manual statuses remain",async()=>{
  const a=fixture();
  await applyItemEffectCopies([a],[{...template,duration:{units:"hours",value:2,expiry:null,expired:false}}],{...source,combat:null});
  await a.createEmbeddedDocuments("ActiveEffect",[{name:"manual",duration:{units:"hours",value:1,expiry:null},start:{time:9162},flags:{}}]);
  assert.deepEqual(await expireAppliedEffectsAfterRest(a,3,9162),["QA rounds AE"]);
  assert.equal(a.effects.size,1);assert.equal(a.effects.get("2").name,"manual");
});

test("same-source reapplication clears previously accumulated actor-local rest",async()=>{
  const a=fixture(),raw={...template,duration:{units:"hours",value:4,expiry:null,expired:false}};
  await applyItemEffectCopies([a],[raw],{...source,combat:null});
  const e=a.effects.get("1");e.flags[SYS].appliedRestThrough=9162+3*3600;
  await applyItemEffectCopies([a],[raw],{...source,combat:null,worldTime:9172});
  assert.equal(e.flags[SYS].appliedRestThrough,null);
  await expireAppliedEffectsAtTime(9172+3600);assert.equal(a.effects.size,1);
  await expireAppliedEffectsAtTime(9172+4*3600);assert.equal(a.effects.size,0);
});
