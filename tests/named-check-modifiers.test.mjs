import test from "node:test";
import assert from "node:assert/strict";
import {modifierTargetGroups,modifierOptionsHTML,manualEffectData,describeChange,modifierRows} from "../module/rules/modifier-ledger.mjs";
import {SKILL_CHECK_CATALOG} from "../module/data/skill-check-catalog.mjs";
import {buildAdventurerChecks,buildSkillChecks} from "../module/rules/skill-checks.mjs";
import {nativeCheckNameChanges} from "../module/rules/check-modifiers.mjs";
import {additiveRollSources} from "../module/rules/roll-sources.mjs";
import {resistanceCheck} from "../module/rules/roll-breakdown.mjs";
const prefix="system.effect.checkinputmod.";
test("picker contains categorized named checks, separate same-name Adventurer/Skill, and custom actor checks",()=>{
 const actor={uuid:"Actor.hero",items:[{type:"skill",name:"Custom",system:{classSkills:[{package:"observation",checks:["Dream Sight"]}]}},{type:"check",name:"Homebrew Survey"}]};
 const groups=modifierTargetGroups(actor), options=groups.flatMap(g=>g.options), keys=options.map(o=>o.key);
 assert.ok(keys.includes(prefix+"adv-climb"));assert.ok(keys.includes(prefix+"skill-climb"));
 assert.ok(keys.includes(prefix+"skill-search"));assert.ok(keys.includes(prefix+"skill-dream-sight"));assert.ok(keys.includes(prefix+"Homebrew Survey"));
 assert.ok(keys.includes("system.effect.package.obse"));assert.ok(keys.includes("system.effect.allac"));
 assert.equal(new Set(options.filter(o=>o.key.startsWith("system.effect.all")).map(o=>o.label)).size,options.filter(o=>o.key.startsWith("system.effect.all")).length);
 assert.match(modifierOptionsHTML(groups,"Adventurer Climb"),/adv-climb/);assert.doesNotMatch(modifierOptionsHTML(groups,"Adventurer Climb"),/skill-climb/);
 const data=manualEffectData(actor,{name:"Slippery cliff",key:prefix+"adv-climb",value:-2,rounds:0});
 assert.equal(data.system.changes[0].key,prefix+"adv-climb");
 assert.equal(describeChange(data.system.changes[0]).label,"Adventurer: Climb");
 assert.throws(()=>manualEffectData(actor,{name:"Unrecognized path",key:prefix+"__proto__",value:2,rounds:0}));
});
test("named variants apply to actual modern sheet model with legacy aliases + named source breakdown, no duplicate or unrelated checks",()=>{
 const key=prefix+"adv-climb";
 const effect={name:"Slippery cliff",system:{changes:[{key,type:"add",value:"-2"}]}};
 const legacy={name:"Old climb bonus",system:{changes:[{key:prefix+"Climb",type:"add",value:"1"}]}};
 const actor={effects:[effect,legacy]};
 const effects={sources:additiveRollSources(actor),byName:{"adv-climb":-2,"skill-climb":3,Climb:1,climb:2},allck:1,allsc:2,allac:3,allsk:4,package:{move:5}};
 const adv=buildAdventurerChecks({advLevel:5,abilities:{str:{mod:2}},effects}).find(r=>r.id==="adv-climb");
 assert.equal(adv.value,5+2+1+2+3+4+1+2-2);
 assert.match(adv.calc,/Slippery cliff/);assert.match(adv.calc,/Old climb bonus/);
 assert.match(adv.effectClass,/sw-stat-plus/);
 const model=buildSkillChecks({catalog:SKILL_CHECK_CATALOG,classes:[{id:"c",name:"Scout",level:5,grants:[{id:"climb",package:"movement"}]}],abilities:{agi:{mod:2}},effects});
 const climb=model.rows.find(r=>r.id==="climb");assert.equal(climb.value,5+2+1+2+3+4+5+3+1+2);
 assert.doesNotMatch(climb.calc,/Slippery cliff/);assert.match(climb.calc,/Old climb bonus/);
 const search=model.rows.find(r=>r.id==="search"); assert.equal(search.value,1+2+3); // no selected class, no class/adv scoped standard bonus
 const neg=buildAdventurerChecks({effects:{byName:{"adv-climb":-2}}}).find(r=>r.id==="adv-climb");assert.match(neg.effectClass,/sw-stat-minus/);
});
test("native check item aliases and resistance breakdown use exact prepared modifiers, no action-check penalty",()=>{
 const byName={Willpower:2,willpower:1,"adv-climb":99},sd={effect:{checkinputmod:byName,allck:1,allsc:2,allac:99,mndres:2},attributes:{advlevel:{value:3}},abilities:{mnd:{mod:2}}};
 assert.equal(nativeCheckNameChanges(sd,"Willpower").reduce((a,c)=>a+c.value,0),3);
 const actor={system:sd,items:[{type:"check",name:"Willpower",system:{checkbase:13,checkskill:"adv",checkabi:"mnd"}}],effects:[{name:"Prayer",system:{changes:[{key:prefix+"Willpower",type:"add",value:2}]}}]};
 const chk=resistanceCheck(actor,"Willpower");
 assert.equal(chk.mod,13);assert.match(JSON.stringify(chk.parts),/Prayer/);
 assert.doesNotMatch(JSON.stringify(chk.parts),/99/);
});
test("native v14 normalized subtract attributed once",()=>{
 const old=globalThis.sw25EffectChanges;
 globalThis.sw25EffectChanges=e=>e.system.changes.map(c=>({...c,mode:2,value:-Number(c.value)}));
 try{
  const actor={effects:[{name:"Penalty",system:{changes:[{key:prefix+"skill-search",type:"subtract",value:2}]}}]};
  assert.equal(additiveRollSources(actor)[prefix+"skill-search"].parts[0].value,-2);
 }finally{globalThis.sw25EffectChanges=old;}
});
test("actual manual modifier prompt submits selected native effect data with duration, without mutating base actor",async()=>{
 const oldFoundry=globalThis.foundry,oldGame=globalThis.game;
 let created;
 const actor={uuid:"Actor.hero",isOwner:true,items:[],createEmbeddedDocuments:async(type,docs)=>{created={type,docs};return docs;}};
 try{
  globalThis.game={time:{worldTime:40},combat:null};
  globalThis.foundry={applications:{api:{DialogV2:{prompt:async opts=>{
    assert.match(opts.content,/modifierSearch/);assert.match(opts.content,/system.effect.checkinputmod.adv-detect/);
    return opts.ok.callback(null,{form:{elements:{effectName:{value:"Keen eye"},key:{value:prefix+"adv-detect"},value:{value:"2"},rounds:{value:"3"}}}});
  }}}}};
  const {addModifier}=await import("../module/rules/modifier-ledger.mjs");
  await addModifier(actor);
  assert.equal(created.type,"ActiveEffect");assert.equal(created.docs[0].system.changes[0].key,prefix+"adv-detect");
  assert.equal(created.docs[0].duration.units,"seconds");assert.equal(created.docs[0].duration.value,30);
 } finally{globalThis.foundry=oldFoundry;globalThis.game=oldGame;}
});
