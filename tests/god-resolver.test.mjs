import test from "node:test";
import assert from "node:assert/strict";
import {deityFor,deityIndexes,deityPackIds,labelDeityChoices,lookupDeity} from "../module/rules/god-resolver.mjs";
// Join segments so the release namespace rewriter does not collapse stable
// and testing fixture IDs into the same value in the staged test suite.
const STABLE=["sw25","ce"].join("-"), TEST=STABLE+"-test";
const CONTENT=["sw25","compendium"].join("-"), TEST_CONTENT=CONTENT+"-test";
const mk=(systemId,slug,rank,canonicalStatus,name=slug)=>({name,flags:{[systemId]:{slug,rank,data:{canonicalStatus}}}});
const pack=(records,calls=[])=>({documentName:"JournalEntry",getIndex:async opts=>{calls.push(opts);return records;}});
test("deity pack IDs stay in the active release channel",()=>{
  assert.deepEqual(deityPackIds(STABLE),[STABLE+".sw25-gods",CONTENT+".sw-gods"]);
  assert.deepEqual(deityPackIds(TEST),[TEST+".sw25-gods",TEST_CONTENT+".sw-gods"]);
  assert.deepEqual(deityPackIds("dnd5e"),[]);
});
test("native pack precedes matching content module, other channels and arbitrary packs ignored",async()=>{
  const sys=TEST, calls=[];
  const packs=new Map([
    [TEST+".sw25-gods",pack([mk(sys,"tidan","ancient",undefined,"Tidan")],calls)],
    [TEST_CONTENT+".sw-gods",pack([mk(sys,"tidan","minor","canon"),mk(sys,"tycheloko","major","canon-supplement","Tycheloko")],calls)],
    [CONTENT+".sw-gods",pack([mk(STABLE,"not-here","major","canon")])],
    ["world.sw-gods",pack([mk(sys,"not-here","major","canon")])]
  ]);
  const cfg={systemId:sys,packs};
  assert.equal((await deityFor("tidan",cfg)).rank,"ancient");
  assert.equal((await deityFor("tycheloko",cfg)).rank,"major");
  assert.equal(await deityFor("not-here",cfg),null);
  assert.ok(calls.every(o=>o.fields.includes(`flags.${TEST}.data.canonicalStatus`)));
});
test("explicit excluded classifications and unknown ranks require manual handling",async()=>{
  const sys=STABLE, records=[
    mk(sys,"zaargias","major","legacy-reference"), mk(sys,"ryujin","major","campaign-local"),
    mk(sys,"elpuce","ancient","canon-lore-only"), mk(sys,"unknown","",undefined), mk(sys,"tidan","ancient","canon","Tidan")
  ];
  const cfg={systemId:sys,packs:new Map([[CONTENT+".sw-gods",pack(records)]])};
  for(const slug of ["zaargias","ryujin","elpuce","unknown","absent"])assert.equal(await deityFor(slug,cfg),null);
  assert.deepEqual(await labelDeityChoices([{id:"tidan",label:"tidan"},{id:"zaargias",label:"Custom Zaargias"}],cfg),[{id:"tidan",label:"Tidan (ancient)"},{id:"zaargias",label:"Custom Zaargias"}]);
});
test("absent and unreadable pack never caches negative answers or blocks fallback",async()=>{
  const sys=STABLE,packs=new Map(),cfg={systemId:sys,packs};
  assert.equal(await deityFor("tidan",cfg),null);
  packs.set(STABLE+".sw25-gods",{documentName:"Item",getIndex:()=>{throw new Error("wrong type");}});
  packs.set(CONTENT+".sw-gods",pack([mk(sys,"tidan","ancient","canon")]));
  assert.equal((await deityFor("tidan",cfg)).rank,"ancient");
});
test("exact slug wins within pack, duplicates not guessed, explicit exclusions cannot be bypassed by lower priority",()=>{
  const sys=STABLE;
  const indexes=[[mk(sys,"x","major","campaign-local"),mk(sys,"y","minor","canon","x"),mk(sys,"z","major","canon"),mk(sys,"z","minor","canon")],[mk(sys,"x","ancient","canon"),mk(sys,"z","ancient","canon")]];
  assert.equal(lookupDeity("x",{systemId:sys,indexes}),null);
  assert.equal(lookupDeity("z",{systemId:sys,indexes}),null);
  assert.equal(lookupDeity("y",{systemId:sys,indexes}).rank,"minor");
});
import {godRank,castOptionsFor} from "../module/rules/spell-ui.mjs";
import {castWindowHTML} from "../module/rules/spell-card.mjs";
test("rank discovery reaches actual cast options; explicit manual supplied rank overrides journals",async()=>{
  const prior=globalThis.game;
  globalThis.game={system:{id:TEST},packs:new Map([[TEST_CONTENT+".sw-gods",pack([
    mk(TEST,"deity","minor","canon"),mk(TEST,"old","major","legacy-reference")
  ])]])};
  try {
    assert.equal(await godRank("deity"),"minor");
    const rule=choices=>({kind:"spell",target:"spell.mpSurcharge",source:{name:"Priest",choices},rawValue:{ancient:0,major:1,minor:2},value:null});
    const opts=choices=>castOptionsFor({system:{_rules:{active:[rule(choices)]}}},{type:"spell",system:{checkskill:"Priest"}});
    const discovered=(await opts({god:"deity"})).surcharges[0];
    assert.equal(discovered.mp,2);assert.equal(discovered.rank,"minor");
    assert.equal((await opts({god:"deity",godRank:"major"})).surcharges[0].mp,1);
    const unknown=(await opts({god:"old"})).surcharges[0];
    assert.equal(unknown.rank,null);
    const html=castWindowHTML({info:{name:"Spell"},sur:{...unknown,label:"Priest"}});
    assert.match(html,/name="influenceRank"/);
    assert.match(html,/minor \(\+2 MP\)/);
    assert.match(html,/Select rank/);
    assert.doesNotMatch(castWindowHTML({info:{name:"Spell"},sur:{...discovered,label:"Priest"}}),/name="influenceRank"/);
  }finally {globalThis.game=prior;}
});
import {resolveInfluenceSurcharge} from "../module/rules/spell-cast.mjs";
test("unknown deity custom outside-influence surcharge can explicitly be zero or a homebrew whole number",()=>{
 const rule={rank:null,map:{ancient:0,major:1,minor:2}};
 const r=(outside,rank,manual)=>resolveInfluenceSurcharge(rule,{outside,rank,manual});
 assert.equal(r(true,null,"").valid,false);
 assert.equal(r(false,null,"").valid,true);
 assert.deepEqual(r(true,null,"0"),{mp:0,valid:true,rank:null,manual:true});
 assert.deepEqual(r(true,"minor","5"),{mp:5,valid:true,rank:null,manual:true});
 assert.equal(r(true,"minor","").mp,2);
 assert.equal(r(true,null,"-1").valid,false);
 assert.equal(r(true,null,"1.5").valid,false);
 assert.equal(resolveInfluenceSurcharge({...rule,rank:"minor"},{outside:true,manual:"0"}).mp,2);
 const html=castWindowHTML({info:{name:"Spell"},sur:{...rule,label:"Priest"}});
 assert.match(html,/name="influenceManual"/);assert.match(html,/including 0/);
});
