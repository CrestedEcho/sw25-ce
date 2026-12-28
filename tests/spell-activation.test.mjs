import {test} from "node:test";
import assert from "node:assert/strict";
import {spellActivation,selectedSpellActivation,resolveSpellCheck,deferredBulletEffect,nativeActivationLabel} from "../module/rules/spell-activation.mjs";
import {spellInfo,castWindowHTML,castCardHTML,rowData} from "../module/rules/spell-card.mjs";
import {compactItemRow} from "../module/sheets/compact-model.mjs";
const make=(castingTime,system={},name="Targeting Sight")=>({id:"a",type:"spell",name,system:{main:false,aux:false,prep:false,usedice:false,mpcost:2,...system},flags:{"sw25-ce":{data:{castingTime}}}});
test("imported Targeting Sight is automatic Minor, not rolled despite native false flags; Major is available",async()=>{
 const it=make("1 Minor Action"), a=spellActivation(it);
 assert.equal(a.label,"Minor Action");assert.equal(a.defaultId,"minor");
 assert.deepEqual(a.modes.map(m=>[m.id,m.check]),[["minor",false],["major",true]]);
 const r=await resolveSpellCheck(selectedSpellActivation(a),4,()=>assert.fail("automatic casting must not roll"));
 assert.equal(r.roll,null); assert.equal(r.cast.total,0);assert.equal(r.cast.fumble,false);
 const major=await resolveSpellCheck(selectedSpellActivation(a,"major"),4,async()=>({total:6,dice:[{total:2}]}));
 assert.equal(major.cast.fumble,true);
 const w=castWindowHTML({info:spellInfo(it)});assert.match(w,/Minor Action · No check \(SV 0\)/);assert.match(w,/Major Action · Casting check/);
 const h=castCardHTML(spellInfo(it),{cast:r.cast,mode:selectedSpellActivation(a)}).html;
 assert.match(h,/Automatic activation/);assert.doesNotMatch(h,/Casting roll/);assert.match(h,/Resolve the listed effect manually/);
 assert.match(rowData(it).sub,/Minor Action/); assert.equal(compactItemRow(it).timing,"Minor / Major");
});
test("Major spells roll even if usedice is false; explicit homebrew overrides",async()=>{
 const a=spellActivation(make("1 Major Action"));assert.equal(a.modes[0].check,true);
 const r=await resolveSpellCheck(a.modes[0],4,async f=>{assert.equal(f,"2d6 + 4");return {total:11,dice:[{total:7}]};});
 assert.equal(r.cast.total,11);
 const home=spellActivation(make("1 Minor Action",{castingTime:"1 Major Action"}));assert.equal(home.defaultId,"major");
 assert.equal(spellActivation(make("1 Major Action",{castingCheck:"automatic"})).modes[0].check,false);
 assert.equal(spellActivation(make("1 Minor Action",{castingCheck:"required"})).modes[0].check,true);
});
test("Preparation only is automatic; longer and unknown timings are retained",()=>{
 const a=spellActivation(make("Combat Prep phase only"));assert.deepEqual(a.modes.map(m=>[m.id,m.check]),[["preparation",false]]);
 assert.equal(spellActivation(make("1 hour")).modes[0].check,true);
 const s=spellActivation(make("Varies; see description"));assert.equal(s.review,true);assert.equal(s.modes[0].check,true);assert.equal(s.modes[1].check,false);
});
test("native flags and explicit manual timing respect homebrew; modern spell flags need no migration",()=>{
 assert.equal(spellActivation(make("1 Major Action",{aux:true})).modes[0].check,false);
 assert.equal(spellActivation(make("1 Minor Action",{castingTime:"Major Action"})).modes[0].check,true);
 assert.equal(spellActivation(make(undefined,{})).modes[0].check,true);
});
test("Magitech ammunition has no immediate injury or status application, but keeps power reference",()=>{
 const item=make("1 Minor Action",{type:"magitech",target:"1 bullet",power:{rate:20,table:[1,2,3,4,5,6,7,8,9,10]},status:{id:"stun",label:"Stun"}},"Solid Bullet");
 assert.equal(deferredBulletEffect(item),true);
 const h=castCardHTML(spellInfo(item),{cast:{automatic:true,total:0},damage:{rate:20,total:9,half:5}}).html;
 assert.match(h,/Bullet prepared/);assert.match(h,/data-sw25-power="20"/);assert.doesNotMatch(h,/data-sw25-(magic-dmg|heal|status)=/);
});
test("feat timing labels derive only known types; unknown homebrew asks for review",()=>{
 assert.equal(nativeActivationLabel({type:"combatability",system:{type:"allways"}}),"Passive");
 assert.equal(nativeActivationLabel({type:"combatability",system:{type:"declaration",prep:true}}),"Combat Preparation / Declared");
 assert.equal(nativeActivationLabel({type:"raceability",system:{}}),"Timing unspecified");
});
