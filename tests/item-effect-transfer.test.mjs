import test from "node:test";
import assert from "node:assert/strict";
import {itemEffectCopy,effectCopyPlan,applyItemEffectCopies,itemEffectTemplates,dispatchItemEffects} from "../module/rules/item-effect-transfer.mjs";
const src={actorName:"A",actorUuid:"Actor.a",itemUuid:"Actor.a.Item.i",combat:{started:true,id:"c",round:2,turn:1},worldTime:100};
const template={_id:"e1",name:"Potion buff",img:"icons/svg/aura.svg",statuses:["poison"],changes:[{key:"system.attributes.efppmod",value:"2",mode:2}],duration:{rounds:3,startRound:8},transfer:true,disabled:true,flags:{"status-effects-rings":{color:"#654321",label:"CUSTOM"},other:{test:true}}};
test("copy preserves user status, ring flags, changes; independent native actor effect and fresh duration",()=>{
 const before=JSON.stringify(template),d=itemEffectCopy(template,src);
 assert.equal(JSON.stringify(template),before);assert.equal(d._id,undefined);assert.equal(d.name,"Potion buff");assert.equal(d.origin,src.itemUuid);
 assert.deepEqual(d.statuses,["poison"]);assert.deepEqual(d.changes,template.changes);assert.equal(d.disabled,false);assert.equal(d.transfer,false);
 assert.deepEqual(d.flags["status-effects-rings"],template.flags["status-effects-rings"]);assert.deepEqual(d.flags.other,{test:true});
 assert.deepEqual(d.flags.sw25,{sourceName:"A",sourceId:"Actor.a"});
 assert.deepEqual(d.duration,{units:"rounds",value:3,expiry:null,expired:false});
 assert.deepEqual(d.start,{time:100,combat:"c",combatant:null,initiative:null,round:2,turn:1});
});
test("out of combat converts rounds to ten-second units; reapply refreshes exact source, not another item",()=>{
 const from={...src,combat:null};let d=itemEffectCopy(template,from);
 assert.equal(d.duration.units,"seconds");assert.equal(d.duration.value,30);assert.equal(d.start.time,100);assert.equal(d.start.round,null);
 const existing=[{...d,id:"current"},{...d,id:"other",flags:{"sw25-ce":{appliedItemEffect:{itemUuid:"Actor.other.Item.i",templateId:"e1"}}}}];
 const p=effectCopyPlan(existing,[template],{...from,worldTime:112});
 assert.equal(p.creates.length,0);assert.equal(p.updates.length,1);assert.equal(p.updates[0]._id,"current");assert.equal(p.updates[0].start.time,112);
});
test("apply helper deduplicates linked token actors, preserves exact source",async()=>{
 let created=0,updated=0;
 const a={uuid:"Actor.target",effects:[],createEmbeddedDocuments:async(_,rows)=>{created+=rows.length;a.effects=rows.map(d=>({...d,id:"new"}))},updateEmbeddedDocuments:async(_,rows)=>{updated+=rows.length}};
 await applyItemEffectCopies([a,a], [template], src);
 assert.equal(created,1);await applyItemEffectCopies([a], [template], src);assert.equal(updated,1);
});
test("self-buff applies directly to owning actor independently of selected tokens",async()=>{
 globalThis.game={user:{isGM:false},combat:null,time:{worldTime:10}};
 let applied=0;const a={uuid:"Actor.a",id:"a",name:"A",isOwner:true,effects:[],createEmbeddedDocuments:async()=>{applied++},updateEmbeddedDocuments:async()=>{}};
 const item={actor:a,uuid:"Actor.a.Item.i",effects:[{toObject:()=>template}],system:{selfbuff:true}};
 const r=await dispatchItemEffects(item,a,[{actor:{uuid:"Actor.other"}}]);
 assert.equal(applied,1);assert.deepEqual(r.actors,[a]);assert.equal(itemEffectTemplates(item)[0],template);
});
