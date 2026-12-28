import test from "node:test";
import assert from "node:assert/strict";
import {buildCreatureChecks,normalizeCreatureChecks} from "../module/rules/creature-checks.mjs";
import {changeCreatureCheck,rollCreatureCheck,creatureSkillCheckModel,bindCreatureSkillChecks} from "../module/sheets/creature-check-ui.mjs";
import {checkReference} from "../module/data/check-reference.mjs";
import {readFileSync} from "node:fs";
const actor=()=>({type:"npc",isOwner:true,system:{sb:{level:20},abilities:{dex:{mod:6}}},flags:{"sw25-ce":{}},async setFlag(s,k,v){this.flags[s][k]=v;}});
test("NPC group modifiers opt in per check without borrowing level/class/ability data",async()=>{
 const a=actor();
 await changeCreatureCheck(a,{group:"technique",field:"bonus",value:6});
 await changeCreatureCheck(a,{id:"conceal",field:"applies",value:true});
 await changeCreatureCheck(a,{id:"conceal",field:"mod",value:-1});
 const m=creatureSkillCheckModel(a),r=m.rows.find(r=>r.id==="conceal");
 assert.equal(r.value,5);assert.equal(r.fixed,12);assert.match(r.formula,/2d6 \+ 6\[Group bonus\] - 1\[Check modifier\]/);
 assert.equal(m.rows.find(r=>r.id==="first-aid").value,0);
 assert.equal(m.rows.find(r=>r.id==="adv-climb").value,0);
 assert.equal(m.title,"NPC Rolls");assert.equal(buildCreatureChecks().title,"Creature Rolls");
 assert.deepEqual(a.system,{sb:{level:20},abilities:{dex:{mod:6}}});
});
test("Custom checks are manually editable and removable; permission gates protect changes",async()=>{
 const a=actor();await changeCreatureCheck(a,{field:"add",value:"Invented lore"});
 let m=creatureSkillCheckModel(a),r=m.rows.find(r=>r.homebrew);assert.ok(r);
 await changeCreatureCheck(a,{id:r.id,field:"group",value:"knowledge"});
 await changeCreatureCheck(a,{id:r.id,field:"purpose",value:"Custom check"});
 await changeCreatureCheck(a,{id:r.id,field:"applies",value:true});
 await changeCreatureCheck(a,{group:"knowledge",field:"bonus",value:4});
 m=creatureSkillCheckModel(a);r=m.rows.find(r=>r.id===r.id&&r.homebrew);
 assert.equal(r.value,4);assert.equal(r.reference.purpose,"Custom check");assert.equal(r.reference.source,"Homebrew");
 assert.equal(await changeCreatureCheck(a,{id:"conceal",field:"remove"}),false);
 a.isOwner=false;assert.equal(await changeCreatureCheck(a,{id:r.id,field:"remove"}),false);
 a.isOwner=true;assert.equal(await changeCreatureCheck(a,{id:r.id,field:"remove"}),true);assert.ok(!creatureSkillCheckModel(a).rows.some(r=>r.homebrew));
});
test("Real GM and player-owner roll entry hides formulas and publishes only the selected outcome",async()=>{
 const a=actor();await changeCreatureCheck(a,{group:"creature",field:"bonus",value:-5});await changeCreatureCheck(a,{id:"adv-climb",field:"applies",value:true});
 const posts=[],rolls=[];let mode="publicroll";
 globalThis.Roll=class{constructor(f){this.formula=f;rolls.push(f);}async evaluate(){this.total=-3;return this;}};
 globalThis.ChatMessage={getSpeaker:()=>({actor:"npc"}),create:async data=>{posts.push(data);return data;}};
 const player={id:"player",isGM:false},gm={id:"gm",isGM:true};
 globalThis.game={user:player,users:[player,gm],settings:{get:()=>mode}};
 try{
   await rollCreatureCheck(a,"adv-climb",{fixed:true});assert.equal(rolls.length,0);assert.deepEqual(posts[0].whisper,[]);assert.match(posts[0].content,/<b>2<\/b>/);assert.equal(posts[0].rolls,undefined);
   await rollCreatureCheck(a,"adv-climb");assert.equal(rolls.length,1);assert.deepEqual(posts[1].whisper,["player","gm"]);assert.match(posts[1].rolls[0].formula,/Group bonus/);
   assert.equal(posts[2].rolls,undefined);assert.deepEqual(posts[2].whisper,[]);assert.match(posts[2].content,/<b>-3<\/b>/);assert.ok(!JSON.stringify(posts[2]).includes("Group bonus"));
   mode="blindroll";await rollCreatureCheck(a,"adv-climb");assert.equal(posts.length,4);assert.deepEqual(posts[3].whisper,["gm"]);assert.equal(posts[3].blind,true);
   mode="selfroll";await rollCreatureCheck(a,"adv-climb",{fixed:true});assert.deepEqual(posts[4].whisper,["player"]);assert.equal(rolls.length,2);
   a.isOwner=false;assert.equal(await rollCreatureCheck(a,"adv-climb"),null);assert.equal(posts.length,5);
   a.isOwner=true;globalThis.game.user=gm;mode="publicroll";await rollCreatureCheck(a,"adv-climb");assert.deepEqual(posts[5].whisper,["gm"]);assert.deepEqual(posts[6].whisper,[]);assert.equal(posts[6].rolls,undefined);
 }finally{delete globalThis.Roll;delete globalThis.ChatMessage;delete globalThis.game;}
});
test("all built-in check summaries have unique recognizable icons, source and restrictions",()=>{
 const rows=buildCreatureChecks().rows;
 assert.ok(rows.every(r=>r.reference.icon&&r.reference.source&&r.reference.restrictions));
 assert.equal(new Set(rows.map(r=>r.reference.icon)).size,rows.length);
 assert.equal(checkReference("weakness").classes,"Rider");
 assert.equal(checkReference("performance").classes,"Bard");
 assert.equal(checkReference("adv-swim").source,"CR II pp.40, 74");
 assert.equal(normalizeCreatureChecks({groups:{technique:"bad",knowledge:Infinity},rows:{"__proto__":{}}}).groups.technique,0);
});
test("partial contains filters, per group fields and plain roll/fixed actions; no contests or class picker",()=>{
 const p=readFileSync(new URL("../templates/actor/sb/sb-skillchecks.hbs",import.meta.url),"utf8");
 for(const field of ["data-creature-search","data-creature-filter","data-creature-change=\"bonus\"","data-creature-change=\"applies\"","data-fixed=\"1\"","skc-reference"])assert.ok(p.includes(field),field);
 assert.ok(p.includes("Optional GM-defined manual check rules"));assert.ok(!p.includes("Contest"));assert.ok(!p.includes("skc-class"));
});

import {createRequire} from "node:module";
let H,DOM;
try{const require=createRequire(import.meta.url);H=require("handlebars");DOM=require("jsdom").JSDOM;}catch{}
test("render real creature partial and exercise its bound controls",{skip:!H||!DOM},async()=>{
 const a=actor(),hb=H.create();hb.registerHelper("checked",v=>v?"checked":"");hb.registerHelper("eq",(a,b)=>a===b);
 await changeCreatureCheck(a,{field:"add",value:"Rare custom check"});
 const context={creatureSkillChecks:creatureSkillCheckModel(a),editable:true,editMode:true};
 const html=hb.compile(readFileSync(new URL("../templates/actor/sb/sb-skillchecks.hbs",import.meta.url),"utf8"))(context);
 const doc=new DOM(html).window.document,sheet={actor:a,isEditable:true,_sbEdit:true};
 bindCreatureSkillChecks(sheet,doc.body);
 const btn=doc.querySelector('[data-creature-filter="technique"]');btn.click();
 assert.equal(doc.querySelector('[data-creature-group="movement"]').hidden,true);
 const search=doc.querySelector("[data-creature-search]");search.value="Conceal";search.dispatchEvent(new doc.defaultView.Event("input"));
 assert.equal(doc.querySelector('[data-creature-row="conceal"]').hidden,false);
 assert.equal(doc.querySelector('[data-creature-row="first-aid"]').hidden,true);
 const group=doc.querySelector('[data-creature-change="bonus"][data-group="technique"]');group.value="6";group.dispatchEvent(new doc.defaultView.Event("change",{bubbles:true}));
 const box=doc.querySelector('[data-creature-change="applies"][data-id="conceal"]');box.checked=true;box.dispatchEvent(new doc.defaultView.Event("change",{bubbles:true}));
 await new Promise(r=>setTimeout(r,0));
 assert.equal(creatureSkillCheckModel(a).rows.find(r=>r.id==="conceal").value,6);
 assert.equal(doc.querySelectorAll(".skc-thumbnail").length,context.creatureSkillChecks.rows.length);
 assert.ok(doc.querySelector(".sw-creature-custom-edit"));
 assert.equal(doc.querySelectorAll("details[open]").length,0);
});

import {buildSkillChecks,buildAdventurerChecks} from "../module/rules/skill-checks.mjs";
import {SKILL_CHECK_CATALOG} from "../module/data/skill-check-catalog.mjs";
test("actual PC skills template retains class picker and roll controls, adds same closed reference details",{skip:!H||!DOM},()=>{
 const hb=H.create();hb.registerHelper("localize",k=>k);hb.registerHelper("concat",(...a)=>a.slice(0,-1).join(""));hb.registerHelper("numberFormat",n=>String(n));
 hb.registerPartial("systems/sw25-ce/templates/actor/parts/actor-checks.hbs","");
 const checks=buildSkillChecks({catalog:SKILL_CHECK_CATALOG});checks.adventurer=buildAdventurerChecks();
 const html=hb.compile(readFileSync(new URL("../templates/actor/parts/actor-skillchecks.hbs",import.meta.url),"utf8"))({skillChecks:checks});
 const doc=new DOM(html).window.document;
 assert.equal(doc.querySelectorAll("select.skc-class").length,checks.rows.length);
 assert.equal(doc.querySelectorAll(".skc-thumbnail").length,checks.rows.length+checks.adventurer.length);
 assert.equal(doc.querySelectorAll(".skc-reference[open]").length,0);
 assert.ok(doc.querySelector('[data-check="conceal"] .skc-reference').textContent.includes("CR I p.102"));
 assert.ok(doc.querySelector('[data-check="adv-swim"] .skc-roll[data-combat="1"]'));
});
