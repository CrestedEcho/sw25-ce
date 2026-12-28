import {test} from "node:test";
import assert from "node:assert/strict";
import {spellMeta, spellsForSkill} from "../module/rules/sb-cast.mjs";
import {blockSpells, spellSchoolKey, fairyAllows, magicBlocks} from "../module/rules/sb-magic.mjs";
import {spellInfo, rowData} from "../module/rules/spell-card.mjs";
import {spellTypeOf, spellLevelOf} from "../module/rules/spell-school.mjs";
const spell=(name, type, school, level, extra={})=>({
  name, uuid:"Compendium.sw25-compendium.sw-spells.Item."+name, type:"spell",
  system:{type,level,...extra}, flags:{"sw25-ce":{data:{school,level,castingTime:"1 Major Action",rangeArea:"1 (10m) / Target"}}},
});
test("catalog level read by spell description and NPC profile eligibility",()=>{
  const low=spell("Energy Bolt","sorcerer","truespeech",1);
  const high=spell("Lightning","sorcerer","truespeech",5);
  assert.equal(spellInfo(high).level,"5");
  assert.match(rowData(high).shortSub,/Lv5/);
  assert.deepEqual(spellsForSkill({schools:["truespeech"],level:3},[low,high]).map(s=>s.name),["Energy Bolt"]);
  assert.deepEqual(spellsForSkill({schools:["truespeech"],level:5},[low,high]).map(s=>s.name),["Energy Bolt","Lightning"]);
});
test("native homebrew level/type/cvalue and explicit timing override older canonical flags",()=>{
  const edited=spell("Custom Light","priest","truespeech",1,{castingTime:"1 Minor Action",cvalue:9,rangeshape:"Touch"});
  edited.flags["sw25-ce"].data.level=8;
  edited.flags["sw25-ce"].data.powerCrit=10;
  assert.equal(spellLevelOf(edited),1);
  assert.equal(spellTypeOf(edited),"priest");
  assert.equal(spellSchoolKey(edited),"divine");
  assert.equal(spellMeta(edited).powerCrit,9);
  assert.equal(spellInfo(edited).range,"Touch");
  assert.equal(spellInfo(edited).activation.modes[0].id,"minor");
  assert.equal(spellsForSkill({schools:["truespeech"],level:15},[edited]).length,0);
  assert.equal(spellsForSkill({schools:["divine"],level:1},[edited]).length,1);
});
test("blank legacy type/school does not mask canonical flags; native-only homebrew works",()=>{
  const legacy=spell("Legacy","","nature",4,{school:""});
  delete legacy.system.level;
  assert.equal(spellTypeOf(legacy),"druid");
  assert.equal(spellMeta(legacy).school,"nature");
  assert.equal(spellMeta(legacy).level,4);
  const homebrew={name:"Wild Flame",type:"spell",system:{type:"sorcerer",level:3}};
  assert.equal(spellMeta(homebrew).school,"truespeech");
  assert.equal(spellInfo(homebrew).level,"3");
});
test("NPC fairy contracts limit pack spells: basic always, elemental matching, special all six, level respected",()=>{
 const basic=spell("Fairy Wish","fairy","fairy",1,{fairytype:"basicfairy"});
 const fire=spell("Fire Bolt","fairy","fairy",3,{fairytype:"propfairy",fairyprop:"fairyfire"});
 const earth=spell("Earth Hammer","fairy","fairy",2,{fairytype:"propfairy",fairyprop:"fairyearth"});
 const special=spell("Special Fairy","fairy","fairy",3,{fairytype:"specialfairy"});
 const tooHigh=spell("Fire Level 8","fairy","fairy",8,{fairytype:"propfairy",fairyprop:"fairyfire"});
 const all=[basic,fire,earth,special,tooHigh];
 const [profile]=magicBlocks({magic:[{school:"fairy",level:5,fairies:["fire"],power:{fixed:14}}]});
 assert.deepEqual(blockSpells(profile,all).map(x=>x.meta.name),["Fairy Wish","Fire Bolt"]);
 assert.equal(fairyAllows(special,["earth","fire","ice","wind","light","dark"]),true);
 assert.equal(fairyAllows(special,["earth","fire","ice","wind","light"]),false);
});

test("historical NPC school aliases remain compatible, including demon vs daemon",()=>{
  for(const [legacy,canonical,bucket] of [
    ["sorcery","truespeech","sorcerer"],["conjury","spiritualism","conjurer"],
    ["demon","abyssal","abyssal"],["abyss","abyssal","abyssal"],
    ["daemon","summoning","daemon"],["wizardry","wizardry","wizard"]
  ]) {
    const x=spell("Legacy","",legacy,2);
    assert.equal(spellSchoolKey(x),canonical);
    assert.equal(spellTypeOf(x),bucket);
    assert.equal(spellMeta(x).school,canonical);
  }
});

import {eligibleSpellDocs,spellCatalogReview} from "../module/rules/spell-catalog.mjs";
import {buildMagicContext} from "../module/rules/sb-magic.mjs";
test("known stale world/owned duplicates cannot mask repaired module spell in either cast path",()=>{
  const canonical={_id:"id123",...spell("Fire","sorcerer","truespeech",3)};
  canonical.uuid="Compendium.sw25-compendium-test.sw-spells.Item.id123";
  Object.assign(canonical.flags["sw25-ce"].data,{slug:"fire",name:"Fire",source:"CR I p. 200"});
  const world=structuredClone(canonical);
  world.uuid="Compendium.world.sw-spells.Item.id123";world.system.level=1;
  const owned=structuredClone(world);
  owned._id="ownedId";owned.uuid="Actor.npc.Item.ownedId";owned._stats={compendiumSource:world.uuid};
  const docs=[owned,world,canonical];
  const old=JSON.stringify(docs);
  assert.equal(spellCatalogReview(owned,docs).canonicalLevel,3);
  assert.equal(spellCatalogReview(world,docs).canonicalLevel,3);
  assert.deepEqual(eligibleSpellDocs(docs),[canonical]);
  assert.deepEqual(spellsForSkill({schools:["truespeech"],level:1},docs),[]);
  assert.deepEqual(spellsForSkill({schools:["truespeech"],level:3},docs).map(x=>x.uuid),[canonical.uuid]);
  function view(level) {
    return buildMagicContext({rawSb:{magic:[{school:"truespeech",level,power:{fixed:10}}]},docs:[world,canonical],owned:[owned]}).blocks[0];
  }
  const lv1=view(1);
  assert.equal(lv1.shown.length,1);
  assert.equal(lv1.shown[0].castable,false);
  assert.equal(lv1.shown[0].catalogReview.nativeLevel,1);
  assert.equal(lv1.shown[0].aboveLevel,true);
  assert.equal(lv1.shown[0].uuid,owned.uuid);
  const lv3=view(3);
  assert.equal(lv3.shown.length,2);
  assert.equal(lv3.shown.find(x=>x.uuid===canonical.uuid).castable,true);
  assert.equal(lv3.shown.find(x=>x.uuid===owned.uuid).castable,false);
  assert.equal(JSON.stringify(docs),old);
  // Explicit homebrew different provenance, different source/name, native 2,
  // and opt-in native Lv1 all retain actual levels.
  for(const custom of [
    {...owned,_stats:{}},
    {...owned,name:"Reimagined Fire"},
    {...owned,system:{...owned.system,level:2}},
    {...owned,flags:{"sw25-ce":{...owned.flags["sw25-ce"],sbSpellLevelOverride:true}}},
  ]) assert.equal(spellCatalogReview(custom,docs),null);
  const custom=structuredClone(owned);custom.flags["sw25-ce"].sbSpellLevelOverride=true;
  assert.deepEqual(spellsForSkill({schools:["truespeech"],level:1},[custom,world,canonical]).map(x=>x.uuid),[custom.uuid]);
});
test("legacy stable source references retain exact identity across namespace staging",()=>{
  const stableSystem=["sw25","ce"].join("-");
  const stableModule=["sw25","compendium"].join("-");
  const canonical={_id:"id123",...spell("Fire","sorcerer","truespeech",3)};
  Object.assign(canonical.flags["sw25-ce"].data,{slug:"fire",name:"Fire",source:"CR I p. 200"});
  canonical.uuid="Compendium."+stableModule+"-test.sw-spells.Item.id123";
  const owned=structuredClone(canonical);
  owned._id="owned";owned.uuid="Actor.npc.Item.owned";
  owned._stats={compendiumSource:"Compendium."+stableModule+".sw-spells.Item.id123"};
  owned.flags={[stableSystem]:canonical.flags["sw25-ce"]};
  owned.system.level=1;
  assert.equal(spellCatalogReview(owned,[canonical]).canonicalLevel,3);
});
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
let Handlebars;
try {Handlebars=createRequire(import.meta.url)("handlebars");}catch{}
test("rendered magic card makes stale owned copy reviewable, not castable", {skip:!Handlebars&&"handlebars unavailable"},()=>{
 const H=Handlebars.create();
 H.registerHelper("and",(...a)=>a.slice(0,-1).every(Boolean));
 H.registerHelper("not",v=>!v);
 H.registerHelper("eq",(a,b)=>a===b);
 H.registerHelper("localize",x=>x);
 H.registerPartial("card",readFileSync(new URL("../templates/actor/sb/sb-magic-card.hbs",import.meta.url),"utf8"));
 const render=H.compile("{{#each cards}}{{> card s=this pos=0}}{{/each}}");
 const base={name:"Test Spell",uuid:"Actor.npc.Item.old",itemId:"old",owned:true,level:3,cost:"5 MP",sub:"Test",catalogReview:{nativeLevel:1,canonicalLevel:3},castable:false};
 const html=render({editable:true,editMode:true,isGM:true,cards:[base]});
 assert.match(html,/Review\/update · stored Lv1/);
 assert.match(html,/data-action="sb-lib-spell-post"/);
 assert.match(html,/data-action="item-edit"/);
 assert.match(html,/data-action="sb-mg-keep-native"/);
 assert.doesNotMatch(html,/data-action="sb-mg-cast"/);
 const play=render({editable:true,editMode:false,isGM:true,cards:[base]});
 assert.doesNotMatch(play,/data-action="sb-mg-keep-native"/);
 assert.match(play,/data-action="sb-lib-spell-post"/);
 const updated=render({editable:true,editMode:false,isGM:true,cards:[{...base,catalogReview:null,castable:true}]});
 assert.match(updated,/data-action="sb-mg-cast"/);
 assert.doesNotMatch(updated,/Review\/update/);
});
