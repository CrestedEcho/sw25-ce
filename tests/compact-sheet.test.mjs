import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import { compactItemRow, compactModel, favoriteChange, actorPinKey, techniqueSummary } from "../module/sheets/compact-model.mjs";
const weapon={id:"w",name:"Sword",type:"weapon",system:{equip:true}};
const sword={id:"w",equipped:true,acc:"5",dmg:"5 / 10 / +3",sub:"Battle Dancer · 1H"};
const spell={id:"s",name:"Light",type:"spell",system:{mpcost:1}};
const song={id:"b",name:"Morale",type:"magicalsong",system:{type:"song",main:true,upget:1,upadd:1,singpoint:13}};
const potion={id:"p",name:"Potion",type:"consumable",system:{quantity:3}};
const feat={id:"f",name:"Aim",type:"combatability",system:{decla:true,clickitem:"all"}};
const checks={rows:[{id:"search",label:"Search",value:3,calc:"Scout 1 + INT 2"},{id:"monster-knowledge",label:"Monster Knowledge",value:0}],adventurer:[{id:"adv-jump",label:"Jump",value:6}]};
const items=[weapon,spell,song,potion,feat];
test("compact actions use source values and native intent labels, rather than mock values or combat gates",()=>{
 const m=compactModel(items,[sword],checks,undefined,{initiative:{value:5},loot:0,evasion:6});
 assert.deepEqual(m.groups.map(g=>g.key),["weapons","features","consumables","magic"]);
 assert.equal(m.rows.find(r=>r.key==="item:w").value,"+5 Acc.");
 assert.match(m.rows.find(r=>r.key==="item:w").summary,/5 \/ 10 \/ \+3/);
 assert.equal(m.rows.find(r=>r.key==="item:s").route,"spell");
 assert.equal(m.rows.find(r=>r.key==="item:b").route,"technique");
 assert.equal(m.rows.find(r=>r.key==="item:p").button,"Use");
 assert.equal(m.rows.find(r=>r.key==="check:search").route,"check");
 assert.equal(m.rows.find(r=>r.key==="check:adv-jump").value,"+6");
 assert.ok(m.hasMonsterKnowledge);
 assert.equal(m.rows.find(r=>r.key==="quick:initiative").value,"+5");
});
test("stored per-user favorites are independent of item state, retain explicit empty list and skip missing items",()=>{
 const before=JSON.stringify(items);
 const m=compactModel(items,[sword],checks,["item:s","check:search","item:s","item:deleted"]);
 assert.deepEqual(m.pins,["item:s","check:search"]);
 assert.deepEqual(compactModel(items,[sword],checks,[]).pins,[]);
 assert.equal(JSON.stringify(items),before);
 const row=compactModel([{...song,system:{...song.system,bookmark:true}}],[sword],checks,undefined);
 assert.deepEqual(row.pins,["item:b"]);
 assert.equal(actorPinKey("Scene.a.Token.b.Actor.c"),"Scene_a_Token_b_Actor_c");
});
test("pin toggle, ordering and invalid keys",()=>{
 const valid=["item:s","item:w","check:search"];
 assert.deepEqual(favoriteChange(["item:w"],"item:s","toggle",valid),["item:w","item:s"]);
 assert.deepEqual(favoriteChange(["item:w","item:s"],"item:s","up",valid),["item:s","item:w"]);
 assert.deepEqual(favoriteChange(["item:w","item:s"],"item:w","down",valid),["item:s","item:w"]);
 assert.deepEqual(favoriteChange(["item:w"],"item:w","toggle",valid),[]);
 assert.deepEqual(favoriteChange(["item:w"],"item:invalid","toggle",valid),["item:w"]);
});
test("song gains and finale costs come from original item fields",()=>{
 assert.equal(techniqueSummary(song),"Gain ↑ 1 · Flourish ↑ 1 (13)");
 assert.equal(techniqueSummary({...song,system:{type:"final",upcost:1,charmcost:2}}),"↑ 1 · ♥ 2");
 assert.equal(compactItemRow({...weapon,system:{equip:false}},[{...sword,equipped:false}]).equipped,false);
});
test("every legacy category retained, journal and biography remain, actual skill rows and spell/technique handlers reused",()=>{
 const t=readFileSync(new URL("../templates/actor/actor-character-compact.hbs",import.meta.url),"utf8");
 for(const tab of ["combat","skills","magic","inventory","classes","effects","bio","sessions"]){
  assert.ok(t.includes('class="tab '+tab+'"'));
  assert.ok(t.includes('class="item" data-tab="'+tab+'"'));
 }
 for(const partial of ["actor-sessions.hbs","actor-skillchecks.hbs","actor-checkskills.hbs","actor-ce7-feats.hbs","actor-effects.hbs","actor-race-bio.hbs","actor-languages.hbs","actor-ce7-belt.hbs","actor-ce7-wallet.hbs","actor-battleweapons.hbs","actor-resources.hbs","actor-magicalsongs.hbs","actor-phaseareas.hbs","actor-tactics.hbs","actor-essenceweave.hbs","actor-spells-sorcerer.hbs","actor-bookmark-item.hbs"]) assert.ok(t.includes(partial),partial);
 assert.match(t,/data-check="monster-knowledge"/);
 assert.match(t,/data-selfcheck/);
 assert.match(t,/data-sw25-adv="classicBookmarks"/);
});

test("same-named owned weapons receive distinct shortcut labels without modifying source names",()=>{
 const other={...weapon,id:"w2"};
 const m=compactModel([weapon,other],[sword,{...sword,id:"w2"}],checks,undefined,{weaponSlots:{w:"Main hand",w2:"Off hand"}});
 assert.deepEqual(m.groups[0].rows.map(r=>r.name),["Sword · Main hand","Sword · Off hand"]);
 assert.equal(weapon.name,"Sword");assert.equal(other.name,"Sword");
});

test("compact action list exposes exact equipped weapon Power data and only real spell Power links",()=>{
 const pt=Array.from({length:21},()=>0);pt[0]=8;pt[1]=10;
 assert.deepEqual(compactItemRow(weapon,[{...sword,powerPt:pt}]).powerPt,pt);
 assert.equal(compactItemRow({...spell,system:{power:0,usepower:false}}).hasSpellPower,false);
 const powered={...spell,system:{mpcost:3,power:{rate:10,table:[1,1,2,3,3,4,5,5,6,7]}}};
 assert.equal(compactItemRow(powered).hasSpellPower,true);
 assert.equal(compactItemRow(powered).spellPower.rate,10);
 assert.equal(compactItemRow(feat).timing,"Declared");
 assert.equal(compactItemRow(song).button,"Use");
});
