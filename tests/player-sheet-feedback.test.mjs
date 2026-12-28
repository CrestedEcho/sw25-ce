import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {featureAvailability,itemTiming,activeEffectBadges,statIndicators,readableResistance} from "../module/sheets/sheet-feedback.mjs";
import {compactModel,compactItemRow} from "../module/sheets/compact-model.mjs";
import {techniqueRowView} from "../module/sheets/technique-table.mjs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("racial upgrades and locked feat slots remain visible but cannot be used",()=>{
 const race={id:"r",type:"raceability",name:"Change Fate (Lv6)",system:{description:"Enhanced effect"},flags:{"sw25-ce":{raceLevel:6,fromRace:"race"}}};
 const feat={id:"f",type:"combatability",name:"Feat",system:{featSource:"slot",featLevel:7,decla:true}};
 const available={...feat,id:"g",system:{...feat.system,featLevel:5}};
 const items=[race,feat,available];
 assert.equal(featureAvailability(race,items,5).eligible,false);
 assert.equal(featureAvailability(race,items,6).eligible,true);
 assert.equal(featureAvailability(feat,items,5).eligible,false);
 assert.equal(featureAvailability(available,items,5).eligible,true);
 assert.equal(featureAvailability({...feat,system:{featSource:""}},items,10).eligible,false);
 const model=compactModel(items,[],null,["item:r"],{advLevel:5});
 assert.equal(model.rows.find(i=>i.id==="r").detail,"Enhanced effect");
 assert.match(model.favorites[0].lockReason,/Lv\. 6/);
 assert.ok(model.rows.find(i=>i.id==="g").hasDeclare);
});
test("all legal timing modes and actual check requirements are readable",()=>{
 const light={type:"spell",system:{resist:"none"},flags:{"sw25-ce":{data:{castingTime:"1 Major Action"}}}};
 assert.deepEqual(itemTiming(light),{label:"Major",checkHint:"Cast roll",tip:"Major Action — Casting check required"});
 const sight={...light,flags:{"sw25-ce":{data:{castingTime:"1 Minor Action"}}}};
 assert.equal(itemTiming(sight).label,"Minor / Major");
 assert.match(itemTiming(sight).tip,/No casting check/);
 assert.equal(itemTiming({type:"raceability",system:{}}).label,"Unspecified");
 assert.equal(readableResistance(light),"N/A");
});
test("spellsong rhythm and Flourish shown as words, not mystery icons",()=>{
 const song={type:"magicalsong",system:{type:"song",upget:1,upadd:1,singpoint:13,resist:"Negates",propname:"Psychic"}};
 const v=techniqueRowView(song);
 assert.equal(v.cost,"Gain 1 Uplifting");
 assert.equal(v.timing,"Major");
 assert.match(v.timingTip,/Performance/);
 assert.match(v.extra,/Flourish 13: \+1 Uplifting/);
 assert.equal(v.resist,"Negated");
 const finale=techniqueRowView({...song,system:{type:"final",upcost:1,charmcost:2}});
 assert.equal(finale.cost,"Spend 1 Uplifting · 2 Enchanting");
});
test("manual fields, applicable native effects and rule reports produce signed non-mutating indicators",()=>{
 const effects=[{id:"one",name:"Morale",disabled:false,changes:[{key:"system.attributes.efhitmod",mode:2,value:"1"}]},
 {id:"two",name:"Disabled",disabled:true,changes:[{key:"system.attributes.efhitmod",mode:2,value:"99"}]},
 {id:"three",name:"Beetleskin",disabled:false,changes:[{key:"system.attributes.efppmod",mode:2,value:"2"}]}];
 const actor={name:"Test PC",items:[],effects:[],allApplicableEffects:()=>effects,flags:{"sw25-ce":{modWhy:{hitmod:"Darkness"}}},
 system:{itemhitbase:8,attributes:{hitmod:-2,efhitmod:1,protectionpoint:6,ppmod:0,efppmod:2,move:{}},abilities:{dex:{racevalue:10,valuebase:8,valuegrowth:0,valuemodify:0,efvaluemodify:1,value:19,mod:3}},rulesReport:{accuracy:{base:8,value:8,steps:[]},defense:{base:5,value:6,steps:[{source:"Shield Training",mode:"add",value:1}]}}}};
 const before=JSON.stringify(actor.system),st=statIndicators(actor);
 assert.equal(st.accuracy.delta,-1);assert.equal(st.accuracy.base,9);assert.equal(st.accuracy.color,"minus");
 assert.match(st.accuracy.tip,/Morale/);assert.match(st.accuracy.tip,/Darkness/);assert.doesNotMatch(st.accuracy.tip,/Disabled/);
 assert.equal(st.defense.delta,3);assert.equal(st.defense.base,3);assert.match(st.defense.tip,/Shield Training/);assert.equal(st.defense.color,"plus");
 assert.equal(st["ability.dex"].delta,1);assert.equal(st["ability.dex"].base,18);
 assert.equal(JSON.stringify(actor.system),before);
 const badges=activeEffectBadges(actor);assert.deepEqual(badges.map(e=>e.name),["Morale","Beetleskin"]);
});
test("compact sidebar contains the quick actions, dock is independent, no duplicate fumble/loot controls",()=>{
 const h=file("templates/actor/actor-character-compact.hbs"),a=h.slice(h.indexOf('<aside class="sw-cp-sidebar"'),h.indexOf('</aside>'));
 assert.ok(a.indexOf("Active effects")>a.indexOf('class="bar mp"'));
 for(const k of ["sw-cp-accuracy","sw-cp-damage","sw-cp-death","sw25-plain-loot","system.hitweapon","system.attackskill","system.dodgeskill","system.attributes.fumble","compact.fumbleXP"])assert.ok(a.includes(k),k);
 assert.equal((h.match(/name="system.attributes.fumble"/g)||[]).length,1);
 assert.match(h,/\{\{#if compact.favoritesOpen\}\}<aside class="sw-cp-favorite-card"/);
 assert.match(h,/data-tab="sessions"/);
 const ajs=file("module/sheets/actor-sheet.mjs");assert.match(ajs,/compactFavoritesOpen/);assert.match(ajs,/sw-favoritescard-toggle/);
 const s=file("templates/actor/parts/actor-spell-item.hbs");assert.match(s,/\{\{#if ..\/isOwner\}\}\{\{#if @root.system.isEdit\}\}/);assert.match(s,/sw25-sr-timing/);assert.match(s,/sw25-sr-resist/);
});
