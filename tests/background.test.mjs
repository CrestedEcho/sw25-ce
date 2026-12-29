import test from 'node:test';
import assert from 'node:assert/strict';
import {backgroundDefinition,backgroundRaceMatches,backgroundCanApply,backgroundActorPatch,handleBackgroundDrop} from '../module/rules/background.mjs';
const classDoc={type:'skill',name:'Sorcerer',system:{exptable:'A',skilllevel:0},toObject(){return {type:this.type,name:this.name,system:{...this.system},_id:'source-class'}}};
const doc={type:'background',name:'Fluorite — Magician',system:{title:'Magician',birthId:'fluorite-3',raceName:'Fluorite',raceKeys:['fluorite'],base:{skill:6,body:0,mind:13},unspentXp:2000,classOptions:[[{name:'Sorcerer',uuid:'Compendium.x.sw-classes.Item.1',level:1}]],status:'2.5',source:'AR Table 1'},toObject(){return {type:this.type,name:this.name,system:structuredClone(this.system),_id:'source-background'}}};
function actor(){return {uuid:'Actor.x',type:'character',isOwner:true,items:[{type:'race',name:'Fluorite'}],system:{race:'Fluorite',attributes:{born:'',totalexp:3000},abilities:{dex:{racevalue:'',valuebase:6},str:{racevalue:'',valuebase:8},int:{racevalue:'',valuebase:5}}},updates:[],async update(p){this.updates.push(p)},async createEmbeddedDocuments(t,docs){const a=docs.map((v,i)=>({...v,id:'new'+i}));this.items.push(...a);return a},async deleteEmbeddedDocuments(t,ids){this.items=this.items.filter(i=>!ids.includes(i.id));}}}
test('background keeps zero and paired base values; total XP includes granted class',()=>{
 const def=backgroundDefinition(doc);assert.equal(def.base.body,0);assert.equal(def.title,'Magician');assert.equal(backgroundRaceMatches(actor(),def),true);assert.equal(backgroundCanApply(actor()),true);
 const p=backgroundActorPatch(def,def.base,[classDoc]);assert.equal(p['system.abilities.str.racevalue'],0);assert.equal(p['system.abilities.vit.racevalue'],0);assert.equal(p['system.abilities.mnd.racevalue'],13);assert.equal(p['system.attributes.totalexp'],3000);assert.ok(!Object.keys(p).some(k=>k.includes('valuebase')));
});
test('exact ancestry match and explicit owned race takes precedence',()=>{
 const a=actor();a.items=[{type:'race',name:'Human'}];assert.equal(backgroundRaceMatches(a,backgroundDefinition(doc)),false);
});
test('native drop applies to fresh actor, records choice, granted class, and does not overwrite A-F rolls',async()=>{
 const a=actor();globalThis.foundry={applications:{api:{DialogV2:{prompt:async()=>0,confirm:async()=>true}}}};globalThis.fromUuid=async()=>classDoc;globalThis.ui={notifications:{info(){}}};
 assert.equal(await handleBackgroundDrop(a,doc),true);assert.equal(a.items.filter(x=>x.type==='background').length,1);assert.equal(a.items.find(x=>x.type==='skill').system.skilllevel,1);assert.equal(a.updates[0]['system.attributes.totalexp'],3000);assert.equal(a.updates[0]['system.abilities.str.racevalue'],0);assert.ok(!('system.abilities.dex.valuebase' in a.updates[0]));
});
test('progressed actors only record name, never their class levels or stats',async()=>{
 const a=actor();a.items.push({type:'skill',name:'Fighter',system:{skilllevel:5}});assert.equal(backgroundCanApply(a),false);globalThis.foundry={applications:{api:{DialogV2:{confirm:async()=>true}}}};await handleBackgroundDrop(a,doc);assert.deepEqual(a.updates,[{'system.attributes.born':'Magician'}]);assert.equal(a.items.find(i=>i.type==='skill').system.skilllevel,5);assert.equal(a.items.find(i=>i.type==='background').flags['sw25-ce'].backgroundReferenceOnly,true);
});
test('cancel and missing class leave actor unchanged',async()=>{
 const a=actor();globalThis.foundry={applications:{api:{DialogV2:{prompt:async()=>null}}}};await handleBackgroundDrop(a,doc);assert.equal(a.items.length,1);
 globalThis.foundry.applications.api.DialogV2.prompt=async()=>0;globalThis.fromUuid=async()=>null;await assert.rejects(handleBackgroundDrop(a,doc),/missing/);assert.equal(a.items.length,1);assert.equal(a.updates.length,0);
});
test('legacy/reference background cannot auto apply; invalid choices are rejected',async()=>{
 const a=actor(),legacy={...doc,system:{...doc.system,status:'legacy/reference'}};globalThis.foundry={applications:{api:{DialogV2:{confirm:async()=>false}}}};await handleBackgroundDrop(a,legacy);assert.equal(a.items.length,1);
 assert.throws(()=>backgroundDefinition({...doc,system:{...doc.system,base:{skill:'unknown',mind:0,body:2}}}),/Unsupported/);
});

test('zero-level class items also count as existing character data',()=>{
 const a=actor();a.items.push({type:'skill',name:'Sorcerer',system:{skilllevel:0}});assert.equal(backgroundCanApply(a),false);
 assert.throws(()=>backgroundDefinition({...doc,system:{...doc.system,base:{skill:false,body:0,mind:3}}}),/Unsupported/);
});
