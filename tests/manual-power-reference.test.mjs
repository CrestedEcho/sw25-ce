import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRequire} from "node:module";
import {powerButtonHTML,powerRollButtonHTML,powerSearchButtonHTML,powerRowHTML,referenceRollResult,referenceAudience,postReferencePowerRoll,postReferencePowerTable,mountReferenceDialog,openPowerTableDialog,registerPowerTableUI} from "../module/rules/power-table-ui.mjs";

const row=[1,2,3,4,5,6,7,8,9,10], item={power:8,row:[11,12,13,14,15,16,17,18,19,20],source:"item"};
const world={power:8,row,source:"journal"};
const req=createRequire(import.meta.url);let JSDOM;try{({JSDOM}=req("jsdom"));}catch{}
const wait=()=>new Promise(r=>setImmediate(r));

test("reference roll selects exact shown row, handles K0 and snake eyes, rejects missing/malformed rates",()=>{
 assert.equal(referenceRollResult(item,3).value,11);
 assert.equal(referenceRollResult(item,12).value,20);
 assert.equal(referenceRollResult(world,7).value,5);
 assert.equal(referenceRollResult({...world,power:0},8).value,6);
 const f=referenceRollResult(item,2);assert.equal(f.value,0);assert.equal(f.fumble,true);
 for(const t of [0,1,13,3.5,NaN])assert.throws(()=>referenceRollResult(world,t));
 for(const r of [{...item,power:""},{...item,power:101},{...item,row:[1,2]}])assert.throws(()=>referenceRollResult(r,8));
 assert.match(powerRollButtonHTML(0,{row,source:"item"}),/data-sw25-direct-roll="true"/);
 assert.equal(powerRollButtonHTML(101),"");
});
test("reference rolls stay within source privacy, including GM/blind/self modes",()=>{
 const user={id:"p",isGM:false},users=[user,{id:"g",isGM:true},{id:"q",isGM:false}];
 assert.deepEqual(referenceAudience(null,"publicroll",user,users),{whisper:[],blind:false});
 assert.deepEqual(referenceAudience(null,"blindroll",user,users),{whisper:["g"],blind:true});
 assert.deepEqual(referenceAudience({whisper:["g","q"]},"publicroll",user,users),{whisper:["g","q"],blind:false});
 assert.deepEqual(referenceAudience({whisper:["g","q"]},"gmroll",user,users),{whisper:["p","g"],blind:false});
 assert.deepEqual(referenceAudience({whisper:["g","q"]},"blindroll",user,users),{whisper:["g"],blind:true});
 assert.deepEqual(referenceAudience({whisper:["g","q"]},"selfroll",user,users),{whisper:["p"],blind:false});
 assert.deepEqual(referenceAudience({whisper:["g"],blind:true},"selfroll",user,users),{whisper:["g"],blind:true});
 assert.throws(()=>referenceAudience({whisper:["q"]},"blindroll",user,users));
});
test("Post Table creates no roll, Roll posts exactly one real 2d6 with no combat/apply flags or item costs",async()=>{
 const data=[];const fakeChat={getSpeaker:()=>({alias:"Tester"}),create:async d=>{data.push(d);return d;}};
 let dice=0;class FakeRoll{constructor(formula){assert.equal(formula,"2d6");dice++;this.total=12;}async evaluate(){return this;}}
 const sourceMessage={whisper:["g"]};
 await postReferencePowerTable(item,{chat:fakeChat,mode:"publicroll",sourceMessage});
 assert.equal(dice,0);assert.equal(data[0].rolls,undefined);assert.match(data[0].content,/Item-specific table/);assert.deepEqual(data[0].whisper,["g"]);
 const r=await postReferencePowerRoll(item,{chat:fakeChat,RollClass:FakeRoll,mode:"publicroll",sourceMessage});
 assert.equal(dice,1);assert.equal(r.result.value,20);assert.equal(data[1].rolls.length,1);assert.match(data[1].content,/table value 20/);assert.equal(data[1].flags,undefined);assert.deepEqual(data[1].whisper,["g"]);assert.doesNotMatch(data[1].content,/data-chain-step|sw25-dc-apply/);
 await assert.rejects(()=>postReferencePowerRoll({...item,row:[]},{chat:fakeChat,RollClass:FakeRoll}));assert.equal(dice,1);
});

test("actual dialog controls keep linked item row pinned, search changes only reference row, click guards prevent duplicate roll and show highlighted result",{skip:!JSDOM},async()=>{
 const d=new JSDOM('<div id="root"><div class="sw25-power-current"></div><input name="powerSearch" type="number"><div class="sw25-power-search-result"></div></div>').window.document;
 const root=d.querySelector('#root'),calls=[];let resolve;
 const roll=async ref=>{calls.push(["roll",ref]);await new Promise(r=>resolve=r);return{result:referenceRollResult(ref,7),blind:false};};
 const post=async ref=>{calls.push(["post",ref]);};
 mountReferenceDialog(root,{current:item,highlight:9,initialPower:8,journal:{8:row,9:row.map(v=>v+100)},roll,post});
 const cur=root.querySelector('.sw25-power-current'),srch=root.querySelector('.sw25-power-search-result'),input=root.querySelector('input');
 assert.match(cur.textContent,/Item-specific table/);assert.equal(srch.querySelector('button'),null);
 input.value=9;input.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));assert.match(srch.textContent,/Power 9/);assert.match(cur.textContent,/Power 8/);
 cur.querySelector('[data-sw25-power-action="roll"]').click();srch.querySelector('[data-sw25-power-action="roll"]').click();assert.equal(calls.length,1);assert.equal(input.disabled,true);
 resolve();await wait();assert.equal(input.disabled,false);assert.equal(cur.querySelector('th[aria-current]').textContent,'7');assert.match(cur.textContent,/table value 15/);assert.deepEqual(calls[0][1].row,item.row);
 srch.querySelector('[data-sw25-power-action="post"]').click();await wait();assert.deepEqual(calls[1][1].row,row.map(v=>v+100));assert.match(srch.textContent,/Table posted to chat/);
 input.value=101;input.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));assert.equal(srch.querySelector('button'),null);
});

test("registered capture handler opens chat row, direct Roll never opens dialog, standalone search opens with valid K0",{skip:!JSDOM},async()=>{
 const d=new JSDOM(`<div data-message-id="private">${powerButtonHTML(8,{row:item.row,source:"item",highlight:4})}${powerRollButtonHTML(8,{row:item.row,source:"item"})}${powerSearchButtonHTML()}</div>`).window.document;
 const calls=[],rolls=[],msg={whisper:["g"]};
 globalThis.document=d;globalThis.Handlebars={registerHelper(){},SafeString:class{}};
 globalThis.game={messages:new Map([["private",msg]]),user:{id:"p",isGM:false},users:[{id:"g",isGM:true}],settings:{get:()=>"publicroll"},sw25:{referencePowerTable:{8:row}}};
 globalThis.ChatMessage={getSpeaker:()=>({alias:"Tester"}),create:async x=>rolls.push(x)};
 globalThis.Roll=class{constructor(){this.total=3;}async evaluate(){return this;}};
 globalThis.foundry={applications:{api:{DialogV2:{wait:async opts=>{calls.push(opts);const element=new JSDOM(opts.content).window.document.body;opts.render(null,{element});return null;}}}}};
 try{
  registerPowerTableUI({8:row});d.querySelector('.sw25-power-lookup:not(.sw25-power-direct)').click();await wait();assert.equal(calls.length,1);assert.equal(rolls.length,0);
  d.querySelector('.sw25-power-direct').click();await wait();assert.equal(calls.length,1);assert.equal(rolls.length,1);assert.match(rolls[0].content,/table value 11/);assert.deepEqual(rolls[0].whisper,["g"]);
  d.querySelector("[data-sw25-search]").click();await wait();assert.equal(calls.length,2);assert.equal(rolls.length,1);
  await openPowerTableDialog({actor:{name:"Hero"}});assert.equal(calls.length,3);assert.match(calls[2].content,/name="powerSearch" value="0"/);
 }finally{for(const k of ['document','Handlebars','game','ChatMessage','Roll','foundry'])delete globalThis[k];}
});

test("character sheet presents shared Power Table header option in either layout",()=>{
 const s=fs.readFileSync(new URL('../module/sheets/actor-sheet.mjs',import.meta.url),'utf8');
 assert.match(s,/if \(this\.actor\?\.type === "character"\) buttons\.unshift\(\{/);assert.match(s,/class: "sw-power-table"/);assert.match(s,/openPowerTableDialog\(\{actor:this\.actor\}\)/);
 for(const lang of ['en','ja','ko'])assert.ok(JSON.parse(fs.readFileSync(new URL(`../lang/${lang}.json`,import.meta.url))).SW25.PowerTable.Open);
});

test("bundled table headings remain compact while explicit item and world overrides identify their sources",()=>{
 assert.match(powerRowHTML(8,row,"bundled"),/^<p><strong>Power 8<\/strong><\/p>/);
 assert.doesNotMatch(powerRowHTML(8,row,"bundled"),/Unofficial community table/);
 assert.match(powerRowHTML(8,row,"journal"),/World Reference Power Table/);
 assert.match(powerRowHTML(8,row,"item"),/Item-specific table/);
});
