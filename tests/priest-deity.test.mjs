import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {priestClass,priestJournal,priestDeityModel,selectPriestDeity,renderPriestDeityCard} from "../module/sheets/priest-deity.mjs";
import {syncGrants} from "../module/rules/grants.mjs";
const SYS="sw25-ce",CONTENT="sw25-compendium",require=createRequire(import.meta.url);
let JSDOM;try{JSDOM=require("jsdom").JSDOM;}catch{}
const grants=[{choose:"god",options:["lyphos","tidan"],level:1},
 {kind:"spell",ref:"banish",level:1},{kind:"spell",ref:"cure-wounds",level:2},
 {kind:"spell",ref:"divine-lyphos/search-barbarous",level:2,when:{god:"lyphos"}},
 {kind:"spell",ref:"divine-lyphos/mind-sending",level:4,when:{god:"lyphos"}},
 {kind:"spell",ref:"divine-lyphos/peace",level:7,when:{god:"lyphos"}},
 {kind:"spell",ref:"divine-tidan/sunlight",level:2,when:{god:"tidan"}},
 {kind:"spell",ref:"divine-tidan/ray",level:4,when:{god:"tidan"}}];
const spell=(ref,name=ref,auto=true)=>({id:ref,type:"spell",name,flags:{[SYS]:{slug:ref,...(auto?{autoFrom:{class:"class1",ref}}:{})}},getFlag(ns,k){return this.flags[ns]?.[k];}});
function fixture({god="lyphos",level=5,isEdit=false,owner=true}={}){
 const writes=[],cls={id:"class1",name:"Priest",type:"skill",system:{skilllevel:level,autoFeats:grants},flags:{[SYS]:{slug:"priest",choices:god?{god}:{}}},
 getFlag(ns,k){return this.flags[ns]?.[k];},async update(data,options){writes.push({data,options});this.flags[SYS].choices.god=data[`flags.${SYS}.choices.god`];}};
 const actor={type:"character",isOwner:owner,system:{isEdit},items:[cls,spell("banish"),spell("cure-wounds"),spell("divine-lyphos/search-barbarous","Search Barbarous")]};
 return {actor,cls,writes,sheet:{actor,isEditable:owner,render(){} }};
}
const doc={_id:"god1",name:"Lyphos",flags:{[SYS]:{slug:"lyphos",rank:"ancient",portrait:"modules/test/full.webp",thumbnail:"modules/test/thumb.webp",data:{title:"God of Harmony",holySymbol:"An ornate symbol of concord",canonicalStatus:"canon",specialSpells:[{ref:"divine-lyphos/mind-sending",name:"Mind Sending"}]}}},sheet:{render(){} }};
test("Priest progression is based on the embedded class and actual learned spells, not the journal",()=>{
 const {actor,cls}=fixture();
 const model=priestDeityModel(actor,cls,{name:"Lyphos",specialSpells:[{ref:"divine-lyphos/mind-sending",name:"Mind Sending"},{ref:"made-up",name:"Not a grant"}]});
 assert.equal(model.selection,"lyphos");assert.deepEqual(model.rows.map(r=>[r.name,r.status]),[["Search Barbarous","Known"],["Mind Sending","Missing"],["Peace","Upcoming"]]);
 assert.equal(model.basicKnown,2);assert.equal(model.basicTotal,2);assert.equal(model.known,1);assert.equal(model.earned,2);assert.equal(model.missing,1);
 cls.flags[SYS].grantOverrides={block:["divine-lyphos/mind-sending"]};
 assert.equal(priestDeityModel(actor).rows[1].status,"Not granted");
 cls.flags[SYS].choices.god="tidan";
 assert.deepEqual(priestDeityModel(actor).rows.map(r=>r.ref),["divine-tidan/sunlight","divine-tidan/ray"]);
 cls.system.skilllevel=0;assert.equal(priestClass(actor),null);
});
test("journal resolution uses the active channel and reuses accessible reference artwork",async()=>{
 const accessible={documentName:"JournalEntry",getIndex:async()=>[doc],getDocument:async()=>doc};
 const hidden={...accessible,visible:false,getDocument:async()=>assert.fail("hidden pack read")};
 const packs=new Map([[SYS+".sw25-gods",hidden],[CONTENT+".sw-gods",accessible],["world.secret",accessible]]);
 const game={packs,user:{isGM:false},system:{id:SYS}};
 const record=await priestJournal("lyphos",{game});assert.equal(record.journal,doc);assert.equal(record.portrait,"modules/test/thumb.webp");assert.equal(record.rank,"ancient");
 assert.equal(await priestJournal("nonexistent",{game}),null);
 packs.set(CONTENT+".sw-gods",{...accessible,getDocument:async()=>({...doc,testUserPermission:()=>false})});assert.equal(await priestJournal("lyphos",{game}),null);
 packs.set(CONTENT+".sw-gods",{...accessible,getIndex:async()=>[doc,doc]});assert.equal(await priestJournal("lyphos",{game}),null);
});
test("new faith selection works in Play mode, changing existing faith requires Edit mode and confirmation",async()=>{
 const f=fixture({god:null}),calls=[];
 const sync=async(a,c,o)=>calls.push({a,c,o});
 assert.equal(await selectPriestDeity(f.sheet,f.cls,{prompt:async()=>"lyphos",sync}),true);
 assert.equal(f.writes.length,1);assert.equal(f.writes[0].options.sw25Slot,true);
 assert.equal(calls.length,1);assert.equal(calls[0].o.prompt,false);
 const pick=async()=>"tidan";
 assert.equal(await selectPriestDeity(f.sheet,f.cls,{prompt:pick,sync,confirm:async()=>true}),false);
 f.actor.system.isEdit=true;
 assert.equal(await selectPriestDeity(f.sheet,f.cls,{prompt:pick,sync,confirm:async()=>false}),false);
 assert.equal(await selectPriestDeity(f.sheet,f.cls,{prompt:async()=>"unknown",sync,confirm:async()=>true}),false);
 assert.equal(await selectPriestDeity(f.sheet,f.cls,{prompt:pick,sync,confirm:async()=>true}),true);
 assert.equal(f.cls.flags[SYS].choices.god,"tidan");assert.equal(calls.length,2);
 f.actor.isOwner=false;assert.equal(await selectPriestDeity(f.sheet,f.cls,{prompt:async()=>assert.fail("observer prompted"),sync}),false);
});
test("explicit resync does not duplicate or adopt an exact manually added canonical spell",async()=>{
 const f=fixture({level:1});
 f.actor.items=[f.cls,spell("banish","Banish",false)];
 f.actor.createEmbeddedDocuments=async()=>assert.fail("manual spell duplicated");
 f.actor.deleteEmbeddedDocuments=async()=>assert.fail("manual spell deleted");
 await syncGrants(f.actor,f.cls,{prompt:false});
 assert.equal(f.actor.items.length,2);assert.equal(f.actor.items[1].getFlag(SYS,"autoFrom"),undefined);
});
test("both actual templates keep deity host outside the conditional spell list",()=>{
 for(const name of ["actor-character-compact.hbs","actor-character-sheet.hbs"]){
  const src=readFileSync(new URL("../templates/actor/"+name,import.meta.url),"utf8");
  assert.match(src,/<div class="sw-priest-host"><\/div>\s*\{\{#if prshow\}\}/);
 }
 const s=readFileSync(new URL("../module/sheets/actor-sheet.mjs",import.meta.url),"utf8");
 assert.match(s,/await renderPriestDeityCard\(this, root\)/);
});
test("actual card stays mounted in Edit and Play, opens a revalidated journal and prevents observer mutation",{skip:!JSDOM},async()=>{
 let opened=0,picked=0,synced=0;
 const record={journal:{sheet:{render(v){assert.equal(v,true);opened++;}}},name:"Lyphos",rank:"ancient",portrait:"thumb.webp",title:"God of Harmony",holySymbol:"Symbol of concord"};
 const dom=new JSDOM("<div class='sw-priest-host'></div>"),root=dom.window.document.body,f=fixture();
 const resolve=async()=>record,pick=async()=>{picked++;return true;},sync=async()=>{synced++;};
 const render=()=>renderPriestDeityCard(f.sheet,root,{resolve,pick,sync});
 const find=a=>root.querySelector(`[data-priest-action="${a}"]`);
 await render();assert.ok(find("journal"));assert.equal(find("choose"),null);assert.equal(find("sync"),null);
 assert.equal(root.querySelector("img").getAttribute("src"),"thumb.webp");
 find("journal").click();await new Promise(r=>setTimeout(r,0));assert.equal(opened,1);
 f.actor.system.isEdit=true;await render();assert.ok(find("choose"));assert.ok(find("sync"));find("choose").click();find("sync").click();await new Promise(r=>setTimeout(r,0));assert.equal(picked,1);assert.equal(synced,1);
 f.actor.isOwner=false;await render();assert.ok(find("journal"));assert.equal(find("choose"),null);assert.equal(find("sync"),null);
 f.actor.isOwner=true;f.actor.system.isEdit=false;f.cls.flags[SYS].choices={};f.actor.items=[f.cls];await render();assert.ok(find("choose"));
 f.cls.system.skilllevel=0;await render();assert.equal(root.querySelector(".sw-priest-deity"),null);
 dom.window.close();
});
