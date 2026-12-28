import {test} from "node:test";
import assert from "node:assert/strict";
import * as mod from "node:module";
import {npcFixedInitiative,npcInitiativePlan,npcInitiativeNeedsRoll,refreshNpcEnemyInitiative,rolledNpcInitiative,setRolledNpcInitiative,evaluateCombatantInitiative} from "../module/rules/npc-initiative.mjs";
const SYS="sw25-ce";
let JSDOM;try{({JSDOM}=mod.createRequire(import.meta.url)("jsdom"));}catch{}
const fixed={flags:{}},rolled={flags:{[SYS]:{rollNpcInitiative:true}}};
const npc=(value,type="monster")=>({type,name:"Monster",system:{sb:{initiative:value},initiativeFormula:String(value)},getRollData:()=>({})});
test("NPC/monster default fixed, rolled fixed-7, unknown fixed does not roll, PC unchanged",()=>{
 assert.equal(npcInitiativePlan(npc(11),fixed).formula,"11");
 assert.equal(npcInitiativePlan(npc(11,"npc"),rolled).formula,"2d6+4");
 assert.equal(npcInitiativePlan(npc(7),rolled).formula,"2d6");
 assert.equal(npcInitiativePlan(npc(5),rolled).formula,"2d6-2");
 assert.equal(npcInitiativePlan(npc(0),rolled).formula,"0");
 assert.equal(npcFixedInitiative({system:{sbView:{initiative:12},sb:{initiative:9},preemptive:8}}),12);
 assert.equal(npcFixedInitiative({system:{sb:{initiative:0},preemptive:10}}),10);
 const pc={type:"character",system:{initiativeFormula:"2d6+6"}};
 assert.deepEqual(npcInitiativePlan(pc,rolled),{formula:"2d6+6",mode:null,fixed:null});
});
test("per-encounter checkbox restricted to unlocked GM, does not clear results or other flags",async()=>{
 const writes=[];
 const combat={flags:{[SYS]:{initiative:{locked:false},mode:"advanced"}},setFlag:async (s,k,v)=>{writes.push([s,k,v]);combat.flags[s][k]=v}};
 assert.equal(await setRolledNpcInitiative(combat,true,{isGM:false}),false);
 assert.equal(rolledNpcInitiative(combat),false);
 assert.equal(await setRolledNpcInitiative(combat,true,{isGM:true}),true);
 assert.equal(rolledNpcInitiative(combat),true);
 assert.equal(rolledNpcInitiative(fixed),false);
 combat.flags[SYS].initiative.locked=true;
 assert.equal(await setRolledNpcInitiative(combat,false,{isGM:true}),false);
 combat.flags[SYS].initiative.locked=false;
 assert.equal(await setRolledNpcInitiative(combat,false,{isGM:true}),true);
 assert.deepEqual(writes,[[SYS,"rollNpcInitiative",true],[SYS,"rollNpcInitiative",false]]);
 assert.equal(combat.flags[SYS].mode,"advanced");
});
test("actual side preflight refreshes stale NPC results once and never PC initiative",async()=>{
 const ids=[],c={id:"m",actor:npc(10),initiative:10,flags:{[SYS]:{npcInitMode:"fixed"}}};
 const pc={id:"pc",actor:{type:"character",system:{initiativeFormula:"2d6+6"}},initiative:13};
 const friend={id:"f",actor:npc(9,"npc"),initiative:null};
 const combat={...structuredClone(rolled),combatants:[c,pc,friend],rollInitiative:async list=>{ids.push(list);for(const id of list){const x=combat.combatants.find(x=>x.id===id);x.initiative=12;x.flags={[SYS]:{npcInitMode:"rolled"}}}}};
 assert.equal(npcInitiativeNeedsRoll(c,fixed),false);
 assert.deepEqual(await refreshNpcEnemyInitiative(combat,x=>x.id!=="f"),["m"]);
 assert.deepEqual(await refreshNpcEnemyInitiative(combat,x=>x.id!=="f"),[]);
 assert.deepEqual(ids,[["m"]]);
 combat.flags[SYS].rollNpcInitiative=false;
 assert.equal(npcInitiativeNeedsRoll(c,combat),true);
 assert.equal(npcInitiativeNeedsRoll(pc,combat),false);
});
class RollMock {
 constructor(formula){this.formula=formula;}
 async evaluate(){this.total=this.formula.startsWith("2d6")?7+Number(this.formula.slice(3)||0):Number(this.formula);this.dice=this.formula.startsWith("2d6")?[{results:[{result:3},{result:4}]}]:[];return this;}
 async toMessage(msg){output.push({formula:this.formula,...msg});}
}
test("native combat roll evaluator stores dice and mode only for NPC/monster rows",async()=>{
 const c={id:"m",actor:npc(12)};
 const a=await evaluateCombatantInitiative(c,rolled,RollMock);
 assert.equal(a.roll.formula,"2d6+5");
 assert.deepEqual(a.update,{_id:"m",initiative:12,[`flags.${SYS}.initDice`]:[3,4],[`flags.${SYS}.npcInitMode`]:"rolled"});
 const b=await evaluateCombatantInitiative(c,fixed,RollMock);
 assert.equal(b.roll.formula,"12");
 assert.equal(b.update[`flags.${SYS}.npcInitMode`],"fixed");
 const p=await evaluateCombatantInitiative({id:"pc",actor:{type:"character",system:{initiativeFormula:"2d6+6"},getRollData:()=>({})}},rolled,RollMock);
 assert.equal(p.roll.formula,"2d6+6");assert.equal(p.update[`flags.${SYS}.npcInitMode`],undefined);
});
let output=[];
test("actual Combat.rollInitiative and side initiative use preference, preserve PC rolls and lock result",{skip:typeof mod.registerHooks!=="function"},async()=>{
 // Stub only unrelated Foundry bootstrap/document module imports to run the
 // actual combat document and tracker source in Node.
 const hooks=mod.registerHooks({resolve(spec,ctx,next){
   if(spec==="../sw25.mjs"&&ctx.parentURL?.endsWith("/documents/combat.mjs"))return {url:"data:text/javascript,export const effectInitPC='Initiative'",shortCircuit:true};
   if(spec==="../documents/item.mjs"&&ctx.parentURL?.endsWith("/sheets/skill-check-ui.mjs"))return {url:"data:text/javascript,export const revealWeakness=()=>{}",shortCircuit:true};
   return next(spec,ctx);
 }});
 globalThis.Combat=class {};
 globalThis.Roll=RollMock;output=[];
 globalThis.ChatMessage={getSpeaker:()=>({alias:"Roll"}),getWhisperRecipients:()=>[{id:"gm"}],create:async msg=>output.push(msg)};
 globalThis.foundry={utils:{escapeHTML:s=>String(s)}};
 globalThis.game={user:{id:"gm",isGM:true},users:{activeGM:{id:"gm"}},system:{id:SYS},settings:{get:()=> "Initiative"},i18n:{has:()=>false,localize:k=>k}};
 globalThis.ui={notifications:{warn:()=>{},info:()=>{}}};
 try {
  const {SW25Combat}=await import("../module/documents/combat.mjs");
  const tracker=await import("../module/rules/combat-tracker.mjs");
  const c={id:"monster",actor:npc(11),initiative:11,flags:{[SYS]:{npcInitMode:"fixed"}},name:"Monster",token:{disposition:-1},hidden:true};
  const p={id:"pc",actor:{type:"character",system:{initiativeFormula:"2d6+6",attributes:{advlevel:{value:4}}},items:[{id:"ini",type:"check",name:"Initiative",system:{checkskill:"adv"}}],getRollData:()=>({}),hasPlayerOwner:true,name:"PC"},initiative:13,flags:{[SYS]:{initDice:[3,4]}},name:"PC",token:{disposition:1}};
  const combat=new SW25Combat();combat.flags={[SYS]:{rollNpcInitiative:true,initiative:{locked:false}}};combat.combatants=[p,c];combat.combatants.get=id=>combat.combatants.find(x=>x.id===id);
  combat.updateEmbeddedDocuments=async(_type,updates)=>{for(const u of updates){const x=combat.combatants.get(u._id);x.initiative=u.initiative;for(const [k,v] of Object.entries(u))if(k.startsWith("flags.")){x.flags[SYS]??={};x.flags[SYS][k.split(".").at(-1)]=v;}}};
  combat.update=async change=>{for(const [k,v] of Object.entries(change))if(k===`flags.${SYS}.initiative`)combat.flags[SYS].initiative=v;};
  const res=await tracker.rollSideInitiative(combat);
  assert.equal(c.initiative,11);assert.equal(c.flags[SYS].npcInitMode,"rolled");
  assert.equal(p.initiative,13);
  assert.equal(res.first,"party");assert.equal(combat.flags[SYS].initiative.locked,true);
  assert.equal(output[0].formula,"2d6+4");assert.deepEqual(output[0].whisper,["gm"]);
  combat.flags[SYS].rollNpcInitiative=false;
  await combat.rollInitiative(["monster","pc"]);
  assert.equal(output[2].formula,"11");assert.equal(output[3].formula,"2d6+6");
  assert.equal(c.flags[SYS].npcInitMode,"fixed");
  // Render the actual Foundry tracker decoration and exercise the checkbox
  // event handler with DOM when preview dependencies are available.
  if(JSDOM){
    const dom=new JSDOM('<div><ol class="combat-tracker"><li class="combatant" data-combatant-id="pc"><span class="token-name">PC</span></li><li class="combatant" data-combatant-id="monster"><span class="token-name">Monster</span></li></ol></div>');
    globalThis.HTMLElement=dom.window.HTMLElement;globalThis.document=dom.window.document;
    const events={};globalThis.Hooks={on:(k,fn)=>{events[k]=fn}};
    game.settings.register=()=>{};
    combat.turns=[p,c];combat.round=0;combat.setFlag=async(s,k,v)=>{combat.flags[s][k]=v;};
    tracker.registerCombatTracker();
    events.renderCombatTracker({viewed:combat},dom.window.document.body);
    let box=dom.window.document.querySelector(".sw25-ct-roll-npc");
    assert.ok(box,"GM checkbox rendered");assert.equal(box.disabled,true);
    await tracker.unlockInitiative(combat);
    events.renderCombatTracker({viewed:combat},dom.window.document.body);
    box=dom.window.document.querySelector(".sw25-ct-roll-npc");
    assert.equal(box.disabled,false);assert.equal(box.checked,false);
    box.checked=true;box.dispatchEvent(new dom.window.Event("change",{bubbles:true}));
    await Promise.resolve();
    assert.equal(combat.flags[SYS].rollNpcInitiative,true);
    game.user.isGM=false;
    events.renderCombatTracker({viewed:combat},dom.window.document.body);
    assert.equal(dom.window.document.querySelector(".sw25-ct-roll-npc"),null);
    assert.match(dom.window.document.querySelector(".sw25-ct-npc-init").textContent,/rolled/);
  }
 }finally{hooks.deregister();}
});
