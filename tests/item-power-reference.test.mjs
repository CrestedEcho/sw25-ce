import test from "node:test";
import assert from "node:assert/strict";
import {itemPowerReferences,itemPowerReferencesHTML} from "../module/rules/item-power-reference.mjs";
import {spellInfo,descCardHTML,castCardHTML} from "../module/rules/spell-card.mjs";
import {featCardHtml} from "../module/ce7/feat-logic.mjs";
import {postTechnique} from "../module/rules/technique-ui.mjs";
const mk=(type,system={},flags={})=>({type,name:"Test",system,flags});
test("verified K0 appears only with actual Power mechanics; plain prose, defaults and gun are not inferred",()=>{
 assert.deepEqual(itemPowerReferences(mk("item",{power:0,description:"Power 10"})),[]);
 assert.deepEqual(itemPowerReferences(mk("spell",{power:0,usepower:false,magicPower:9})),[]);
 assert.deepEqual(itemPowerReferences(mk("weapon",{category:"gun",power:0,usepower:false})),[]);
 assert.equal(itemPowerReferences(mk("consumable",{power:0,usepower:true}))[0].power,0);
});
test("prepared rates and rows; item-specific legacy cells and power-rate modifier use roller priority",()=>{
 const row=[1,1,2,3,3,4,5,5,6,7],s={power:10,usepower:true,powertable:[],...Object.fromEntries(row.map((v,i)=>["pt"+(i+3),v]))};
 assert.deepEqual(itemPowerReferences(mk("consumable",s))[0].row,row);
 assert.equal(itemPowerReferences(mk("consumable",s))[0].source,"item");
 const pt=Array(21).fill(null);pt[0]=10;pt[20]=2;
 const p=itemPowerReferences(mk("weapon",{power:10,powertable:pt}))[0];
 assert.equal(p.power,12);assert.equal(p.source,"bundled");
 const flags={"sw25-ce":{data:{stats:{Power:"10",powerTable:row}}}};
 assert.deepEqual(itemPowerReferences(mk("consumable",{power:0,usepower:false},flags))[0].row,row);
});
test("free descriptions offer direct raw roll and view, staged use has view only, no duplicate badges",()=>{
 const item=mk("combatability",{power:12,usepower:true});
 const h=featCardHtml(item);
 assert.match(h,/View Power 12/);assert.match(h,/Roll Power 12/);assert.match(h,/data-sw25-direct-roll="true"/);
 assert.doesNotMatch(itemPowerReferencesHTML(item,{direct:false}),/data-sw25-direct-roll/);
 assert.equal(itemPowerReferencesHTML(item,{existingContent:'<button data-sw25-power="12">' }),"");
 const info=spellInfo(mk("spell",{power:{rate:20,table:[1,2,3,4,5,6,7,8,9,10]}}));
 assert.match(descCardHTML(info),/Roll Power 20/);
 assert.match(castCardHTML(info).html,/Table Power 20/);
 assert.doesNotMatch(castCardHTML(info).html,/data-sw25-direct-roll/);
});
test("canonical technique metadata uses actual rating and reference posting leaves actor untouched",async()=>{
 const item={...mk("magicalsong",{power:0,usepower:false,type:"finale",description:"Test finale"},{"sw25-ce":{technique:{version:1,powerResult:"damage",powerRate:20}}}),id:"it"};
 const actor={id:"a",uuid:"Actor.a",isOwner:true,items:new Map(),system:{mp:{value:8}},update(){throw Error("No mutation");}};
 const user={id:"u",isGM:true};
 globalThis.game={user,users:[user],settings:{get:()=>null},time:{worldTime:0},modules:new Map()};
 globalThis.canvas={scene:{id:"s"}};
 globalThis.foundry={applications:{ux:{TextEditor:{implementation:{enrichHTML:async v=>v}}}},utils:{escapeHTML:String}};
 globalThis.ChatMessage={getSpeaker:({actor})=>({actor:actor.id}),create:async data=>data};
 globalThis.Roll=class{constructor(){throw Error("No roll until explicitly requested");}};
 const msg=await postTechnique(actor,item,{reference:true});
 assert.match(msg.content,/Roll Power 20/);assert.match(msg.content,/Reference only — no resources spent/);
 assert.equal(msg.flags["sw25-ce"],undefined);assert.equal(actor.system.mp.value,8);
});
test("manual reference with no structured rate opens search, without guessing a number",()=>{
 const item=mk("item",{power:0,description:"Consult the Power Table for the result."});
 const h=itemPowerReferencesHTML(item);
 assert.match(h,/Open Power Table/);
 assert.doesNotMatch(h,/Roll Power |data-sw25-direct-roll/);
 assert.equal(itemPowerReferencesHTML(mk("item",{power:0,description:"Plain prose"})),"");
});
