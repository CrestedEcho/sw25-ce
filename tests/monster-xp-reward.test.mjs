import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import {prepareStatBlock,STAT_DEFAULTS} from "../module/rules/statblock.mjs";
import {buildStatBlockContext,foldSubmitData,monsterXpReward,parseMonsterXpReward} from "../module/rules/statblock-sheet-data.mjs";

const read = p => fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const single={level:3,parts:[{name:"Body",count:1,hp:22,hpValue:22,isCore:true}]};
const multi={level:5,parts:[{name:"Main",count:1,hp:40,hpValue:0,isCore:true},{name:"Wings",count:2,hp:20,hpValue:20},{name:"Tail",count:1,hp:15,hpValue:15}]};
const xp=(raw, legacy={}) => monsterXpReward(prepareStatBlock(raw,legacy,"monster"),raw,legacy);

test("informational XP suggestion: level × total sections × 10 per PC; grouped counts and all sections, independent of HP or shards",()=>{
  assert.equal(xp(single).display,30);
  assert.equal(xp(multi).display,200);
  assert.equal(xp({...multi,swordShards:9}).display,200);
  assert.equal(xp({level:4,partCount:7}).display,280);
  assert.equal(xp({level:2,partCount:99,parts:multi.parts}).display,80,"actual structured parts win");
  assert.equal(xp({level:4,partCount:0}).display,40);
  assert.equal(xp({level:4,parts:{0:{name:"Main",count:1},1:{name:"Claws",count:3}}}).display,160);
  assert.equal(xp({},{monlevel:8}).display,80);
  assert.equal(xp({},{monlevel:1,type:"Animal"}).display,10);
  assert.equal(xp({},{monlevel:1}).hasValue,false,"old default Lv1 cannot invent XP for blank actor");
  assert.equal(xp({}).display,null);
  assert.equal(xp({level:1}).display,10,"explicit Lv1 is valid");
  assert.equal(xp({level:null,parts:[{name:"Blank section"}]},{monlevel:1}).display,null);
});
test("authored zero and explicit positive rewards override suggestion without actor mutation; clearing returns RAW",()=>{
  const raw={...multi,xpReward:0};
  const source=JSON.stringify(raw);
  assert.equal(xp(raw).isManual,true);assert.equal(xp(raw).value,0);assert.equal(xp(raw).display,0);
  assert.equal(xp(raw).suggested,200);
  assert.equal(xp({...raw,xpReward:125}).display,125);
  assert.equal(xp({...raw,level:9,xpReward:125}).display,125);
  assert.equal(xp({...raw,xpReward:null}).display,200);
  assert.equal(xp({xpReward:0}).display,0);
  assert.equal(JSON.stringify(raw),source);
  assert.equal(STAT_DEFAULTS().xpReward,null);
  const t=JSON.parse(read("template.json"));
  assert.equal(t.Actor.monster.sb.xpReward,null);assert.equal(t.Actor.npc.sb.xpReward,null);
  assert.equal(t.Actor.character.sb?.xpReward,undefined);
});
test("form normalization preserves zero/blank, rejects invalid unsafe inputs, and does not update unrelated data",()=>{
  const k="system.sb.xpReward";
  for (const value of ["0",0," 0 ","240",240,"",null]) {
    const expected=value===""||value===null?null:Number(value);
    assert.deepEqual(foldSubmitData({[k]:value},single),{[k]:expected});
    assert.equal(parseMonsterXpReward(value).valid,true);
  }
  for(const value of ["-1","2.5",4.1,"1e6","oops",true,Infinity,Number.MAX_SAFE_INTEGER+1,{}]) {
    assert.equal(parseMonsterXpReward(value).valid,false);
    assert.deepEqual(foldSubmitData({[k]:value,name:"Name"},{...single,xpReward:20}),{name:"Name"});
  }
  assert.deepEqual(foldSubmitData({name:"Renamed"},multi),{name:"Renamed"});
  assert.deepEqual(foldSubmitData({[k]:"50"},multi,["xpReward"]),{[k]:50},"reward is not a combat-stat override");
});

test("actual SW25StatBlockSheet submit entry permits GM monster Edit, blocks non-GM/play/NPC, and warns on invalid values",async()=>{
 const Base=class {};
 const warnings=[];
 for(const name of ["Actor","Item","Combat","ActiveEffect","Token"])globalThis[name]=Base;
 globalThis.Hooks={on:()=>{},once:()=>{}};
 globalThis.Handlebars={registerHelper:()=>{}};
 globalThis.foundry={appv1:{sheets:{ActorSheet:class {_getSubmitData(data){return data;}},ItemSheet:Base}},applications:{sheets:{ActiveEffectConfig:Base}},utils:{flattenObject:x=>x,escapeHTML:String}};
 globalThis.game={user:{isGM:true},i18n:{localize:String}};
 globalThis.ui={notifications:{warn:m=>warnings.push(m)}};
 const {SW25StatBlockSheet}=await import("../module/sheets/statblock-sheet.mjs");
 const sheet=new SW25StatBlockSheet();
 sheet.actor={type:"monster",_source:{system:{sb:{xpReward:25}}},system:{sbView:{locked:[]}}};
 sheet.isEditable=true;sheet._sbEdit=true;
 const field="system.sb.xpReward";
 assert.deepEqual(sheet._getSubmitData({[field]:"0"}),{[field]:0});
 assert.deepEqual(sheet._getSubmitData({[field]:""}),{[field]:null});
 assert.deepEqual(sheet._getSubmitData({[field]:"123"}),{[field]:123});
 assert.deepEqual(sheet._getSubmitData({[field]:"-2"}),{});
 assert.deepEqual(warnings,["SW25.SB.XpRewardInvalid"]);
 assert.equal(sheet.actor._source.system.sb.xpReward,25,"no direct writes or player modifications from submit parser");
 sheet._sbEdit=false; assert.deepEqual(sheet._getSubmitData({[field]:"42"}),{});
 sheet._sbEdit=true; game.user.isGM=false;assert.deepEqual(sheet._getSubmitData({[field]:"42"}),{});
 game.user.isGM=true; sheet.actor.type="npc";assert.deepEqual(sheet._getSubmitData({[field]:"42"}),{});
 delete globalThis.game;delete globalThis.foundry;delete globalThis.Hooks;delete globalThis.Handlebars;delete globalThis.ui;
});

const req=createRequire(import.meta.url);let H,JSDOM;try{H=req("handlebars");({JSDOM}=req("jsdom"));}catch{}
test("actual rendered stat-block form shows reward in Play/Edit, serializes explicit zero and clear, hides from player and NPC",{skip:!H||!JSDOM},()=>{
 const hb=H.create(),en=JSON.parse(read("lang/en.json"));
 const localize=key=>key.split(".").reduce((obj,k)=>obj?.[k],en)??key;
 for(const [key,helper] of Object.entries({
  localize,checked:v=>v?"checked":"",and:(...p)=>p.slice(0,-1).every(Boolean),or:(...p)=>p.slice(0,-1).some(Boolean),eq:(a,b)=>a===b,not:v=>!v,
  selectOptions:()=>"",editor:v=>new H.SafeString(v??"")
 }))hb.registerHelper(key,helper);
 for(const sub of ["templates/actor/sb","templates/actor/parts"])for(const file of fs.readdirSync(new URL("../"+sub,import.meta.url)).filter(f=>f.endsWith(".hbs")))hb.registerPartial("systems/sw25-ce/"+sub+"/"+file,read(sub+"/"+file));
 const render=hb.compile(read("templates/actor/actor-statblock-sheet.hbs"));
 const ctx=(raw,editMode,isGM=true,type="monster")=>({...buildStatBlockContext({type,raw,view:prepareStatBlock(raw,{},type),isGM}),actor:{name:"Example"},editMode,playMode:!editMode,editable:true,items:[],magic:{has:false}});
 const doc=(raw,editMode,isGM,type)=>new JSDOM(render(ctx(raw,editMode,isGM,type))).window.document;
 const play=doc(multi,false);
 assert.match(play.querySelector(".sb-xp-reward").textContent,/200 XP/);
 assert.match(play.querySelector(".sb-xp-reward").getAttribute("title"),/384, 387/);
 assert.equal(play.querySelector("[name='system.sb.xpReward']"),null);
 const edit=doc({...multi,xpReward:0},true);
 const field=edit.querySelector("[name='system.sb.xpReward']");
 assert.equal(field.value,"0");assert.equal(field.placeholder,"200");
 assert.equal(new edit.defaultView.FormData(edit.querySelector("form")).get(field.name),"0");
 field.value="";
 assert.equal(foldSubmitData({[field.name]:new edit.defaultView.FormData(edit.querySelector("form")).get(field.name)},multi)[field.name],null);
 assert.match(doc({...multi,xpReward:0},false).querySelector(".sb-xp-reward").textContent,/0 XP/);
 assert.match(doc({},false).querySelector(".sb-xp-reward").textContent,/Not set/);
 assert.equal(doc(multi,false,false).querySelector(".sb-xp-reward"),null);
 assert.equal(doc(multi,false,true,"npc").querySelector(".sb-xp-reward"),null);
});
