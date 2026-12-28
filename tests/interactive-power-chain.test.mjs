import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {POWER_TABLE} from "../module/data/power-table.mjs";
import {powerChainHTML,damageCardHTML} from "../module/rules/damage-card.mjs";
import {weaponClassCritMod,weaponCritValue} from "../module/rules/crit-value.mjs";
import {collectCharacterRules} from "../module/rules/character-rules.mjs";
import {weaponExtras,toLegacy} from "../module/rules/engine.mjs";
import {pcWeaponBattle,modifierSteps} from "../module/rules/weapon-battle.mjs";
import {dualWieldPlan} from "../module/rules/dual-wield.mjs";
const p=(power=8,crit=10,bonus=4)=>{const pt=Array(21).fill(0);pt[0]=power;pt[1]=crit;pt[13]=bonus;return pt;};
async function loadRollAndFlow(){
  const dir=mkdtempSync(join(tmpdir(),"sw25-chain-"));
  const base=new URL("../module/helpers/powerroll.mjs",import.meta.url);
  const rollPath=join(dir,"powerroll.mjs");
  const rollSrc=readFileSync(base,"utf8").replace(/import \{ rpt \} from "\.\.\/sw25\.mjs";/,"const rpt={};").replace("../rules/power-lookup.mjs",new URL("../rules/power-lookup.mjs",base).href).replace("../rules/crit-value.mjs",new URL("../rules/crit-value.mjs",base).href);
  writeFileSync(rollPath,rollSrc);
  const flowBase=new URL("../module/rules/attack-flow.mjs",import.meta.url);
  const flowPath=join(dir,"attack-flow.mjs");
  const flowSrc=readFileSync(flowBase,"utf8").replace(/from "([^"]+)"/g,(_,ref)=>`from "${ref.endsWith("/powerroll.mjs")?new URL("file://"+rollPath).href:new URL(ref,flowBase).href}"`);
  writeFileSync(flowPath,flowSrc);
  globalThis.foundry={utils:{escapeHTML:s=>String(s)}};
  const hooks={};globalThis.Hooks={on:(n,fn)=>{(hooks[n]??=[]).push(fn)}};
  const flow=await import(flowPath);
  flow.registerAttackFlow();
  return {roll:await import(rollPath),flow,hooks};
}
function scripted(pairs){
  const q=pairs.slice();let count=0;
  globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){count++;const d=q.shift();assert.ok(d,"Unexpected extra dice roll");this.terms=[{results:d.map(result=>({result}))}];this.dice=this.terms;this.total=d.reduce((a,b)=>a+b,0);return this;}};
  return {get count(){return count},get left(){return q.length}};
}
test("interactive steps roll exactly one pair, persist state, accumulate three criticals, then apply once",async()=>{
  const {roll,flow,hooks}=await loadRollAndFlow();const spy=scripted([[5,5],[6,4],[5,5],[3,3]]);
  let messages=[];let actor={id:"actor",name:"Hero",img:"",type:"character",isOwner:true,items:new Map()};
  const warnings=[];
  globalThis.ui={notifications:{warn:m=>warnings.push(m),error:m=>assert.fail(m)}};
  globalThis.game={user:{id:"user",name:"Hero",targets:[]},users:[],actors:new Map([[actor.id,actor]]),messages:{get:id=>messages.find(m=>m.id===id),get contents(){return messages}},settings:{get:()=>"publicroll"},i18n:{has:()=>false}};
  globalThis.canvas={tokens:{controlled:[]}};
  globalThis.ChatMessage={getSpeaker:()=>({actor:actor.id}),applyRollMode(){},create:async data=>{
    const msg={...data,id:`msg-${messages.length}`,isOwner:true,isContentVisible:true,getFlag:(s,key)=>msg.flags?.[s]?.[key],update:async patch=>{for(const [k,v] of Object.entries(patch)){const keys=k.split(".");let obj=msg;for(const part of keys.slice(0,-1))obj=obj[part]??={};obj[keys.at(-1)]=v;}return msg;}};
    messages.push(msg);return msg;
  }};
  const m=await flow.postDamageCard(actor,{state:{name:"Rapier"},damage:{type:"power",formula:"2d6",pt:p(),label:"K8 C10 +4",bonusParts:[{label:"Fighter",value:4}]}});
  assert.equal(spy.count,1);assert.match(m.content,/CRITICAL/);assert.match(m.content,/Roll again/);assert.doesNotMatch(m.content,/sw25-dc-panel/);
  const next=async(step,duplicate=false)=>{
    let cb;const btn={dataset:{chainStep:String(step)},disabled:false,addEventListener:(_,fn)=>{cb=fn}};
    const root={querySelector:s=>s===".sw25-chain-next"?btn:null};
    hooks.renderChatMessageHTML.forEach(fn=>fn(m,root));
    assert.ok(cb);
    const ev={preventDefault(){}};
    if(duplicate)await Promise.all([cb(ev),cb(ev)]);else await cb(ev);
    return cb;
  };
  const stale=await next(1,true);assert.equal(spy.count,2);
  await stale({preventDefault(){}});assert.equal(spy.count,2,"stale button must not roll");
  assert.match(m.content,/CRITICAL CHAIN ×2/);
  await next(2);assert.equal(spy.count,3);assert.match(m.content,/CRITICAL CHAIN ×3/);
  await next(3);assert.equal(spy.count,4);assert.doesNotMatch(m.content,/Roll again/);assert.match(m.content,/sw25-dc-panel/);
  const state=m.getFlag("sw25-ce","dmgcard"),expected=3*POWER_TABLE[8][7]+POWER_TABLE[8][3]+4;
  assert.equal(state.total,expected);assert.equal(state.chain.pending,false);assert.equal(state.chain.rolls.length,4);assert.equal(messages.length,4);
  assert.equal(roll.summarizePowerChain(state.chain).firstTotal,POWER_TABLE[8][7]+4);
  assert.equal(spy.left,0);
  const targetActor={id:"target",name:"Target",type:"character",isOwner:true,system:{hp:{value:50,max:50},attributes:{protectionpoint:2}}};
  let writes=0;
  targetActor.update=async patch=>{writes++;targetActor.system.hp.value=patch["system.hp.value"];};
  canvas.tokens.controlled=[{id:"target-token",actor:targetActor,document:{name:"Target"}}];
  const handlers={};const panel={innerHTML:"",addEventListener:(type,fn)=>handlers[type]=fn};
  hooks.renderChatMessageHTML.forEach(fn=>fn(m,{querySelector:s=>s===".sw25-dc-panel"?panel:null}));
  const go={disabled:false};const ev={preventDefault(){},target:{closest:s=>s===".sw25-dc-go"?go:null}};
  await Promise.all([handlers.click(ev),handlers.click(ev)]);
  assert.equal(writes,1);assert.equal(targetActor.system.hp.value,50-expected+2);assert.match(m.content,/Damage already applied/);
  await handlers.click(ev);assert.equal(writes,1,"stale Apply cannot repeat damage");

});
test("pure chain: first or follow-up double 1; manual modifiers, first-only ray, changed Power, half",async()=>{
 const {roll}=await loadRollAndFlow();let pt=p(8,10,4);pt[16]=1;pt[17]=2;pt[19]=1;
 let c=roll.createPowerChain("2d6",pt,{}, {powerRollParts:[{label:"Lethal Strike I",value:1}],criticalRayParts:[{label:"Critical Ray rank A",value:2}]});
 c=roll.advancePowerChain(c,[3,4]);assert.equal(c.rolls[0].total,10);assert.equal(c.pending,true);assert.match(powerChainHTML(c),/Lethal Strike I/);
 c=roll.advancePowerChain(JSON.parse(JSON.stringify(c)),[4,5]);assert.equal(c.rolls[1].total,10);assert.equal(c.rolls[1].power,9);assert.doesNotMatch(JSON.stringify(c.rolls[1].modifiers),/Critical Ray/);
 c=roll.advancePowerChain(c,[1,1]);assert.equal(c.pending,false);const result=roll.summarizePowerChain(c);assert.equal(result.fumbleXP,0);assert.equal(result.powerResult,POWER_TABLE[8][7]+POWER_TABLE[9][7]+4);assert.match(powerChainHTML(c),/previous damage retained/);assert.throws(()=>roll.advancePowerChain(c,[6,6]),/finished/);
 c=roll.advancePowerChain(roll.createPowerChain("2d6",pt,{}),[1,1]);assert.equal(roll.summarizePowerChain(c).fumbleXP,50);assert.equal(roll.summarizePowerChain(c).powerResult,0);
 pt[14]=1;pt[15]=2;c=roll.advancePowerChain(roll.createPowerChain("2d6",pt,{}),[5,5]);assert.equal(c.pending,false);assert.equal(roll.summarizePowerChain(c).powerResult,Math.ceil((POWER_TABLE[8][9]+4)/2)+2);
 pt=p(8,13,4);pt[17]=6;c=roll.advancePowerChain(roll.createPowerChain("2d6",pt,{}),[6,6]);assert.equal(c.pending,false);assert.equal(c.rolls[0].total,12);
});
const skill={id:"bd",name:"Battle Dancer",type:"skill",system:{skilllevel:5,skilltype:"fighterskill",exptable:"A"}};
const ability=(name,slug,rules=[],level=1)=>({id:slug,name,type:"combatability",system:{rules,featSource:"slot",featLevel:level},flags:{"sw25-ce":{slug}}});
test("actual existing Aimed and Lethal feat rules: only declared, proper scoped totals and source names",()=>{
  const aimed=ability("Aimed Attack I","aimed-attack-i",[{key:"attack.critThreshold",value:1,mode:"add",predicate:["declared:aimed-attack"]}]);
  const lethal=ability("Lethal Strike I","lethal-strike-i",[{key:"check.evasion",value:-2,mode:"add",predicate:["declared:lethal-strike","duration:1round"]}]);
  const rapier={category:"sword",checkskill:"Battle Dancer",power:8,cvalue:10,powertable:p()};
  const items=[skill,aimed,lethal];
  let e=collectCharacterRules({},items);
  assert.equal(weaponClassCritMod(toLegacy(e.active,e.ctx),"Battle Dancer"),0);
  assert.equal(weaponExtras(e.active,rapier,e.ctx).accuracy.value,0);
  e=collectCharacterRules({},items,{declared:["aimed-attack"]});
  const ex=weaponExtras(e.active,rapier,e.ctx);
  assert.equal(ex.accuracy.value,1);
  assert.equal(weaponCritValue(10,0,weaponClassCritMod(toLegacy(e.active,e.ctx),"Battle Dancer")),11);
  assert.match(modifierSteps(ex.accuracy.steps)[0].label,/Aimed Attack I/);
  e=collectCharacterRules({},items,{declared:["lethal-strike"]});
  const ax=weaponExtras(e.active,rapier,e.ctx);
  assert.equal(ax.powerRoll.value,1);assert.equal(weaponExtras(e.active,{category:"bow"},e.ctx).powerRoll.value,0);
  const b=pcWeaponBattle(rapier,{}, {extraPowerRoll:ax.powerRoll.value,powerRollParts:modifierSteps(ax.powerRoll.steps)});
  assert.equal(b.pt[16],1);assert.match(b.powerRollParts[0].label,/Lethal Strike I/);
});
test("Dual Wielding: only eligible equipped 1H weapons, two attacks, penalty is separate",()=>{
 const w=(id,name,usage="1H",reqstr=10)=>({id,name,type:"weapon",system:{equip:true,usage,reqstr}});
 const main=w("a","Sword"),off=w("b","Rapier"),dual=ability("Dual Wielding","dual-wielding");
 const list=[skill,dual,main,off];
 const actor={items:list,system:{equipSlots:{mainHand:"a",offHand:"b"}}};
 assert.deepEqual(dualWieldPlan(actor,"a"),{nextItemId:"b",nextName:"Rapier",penalty:-2,twin:false});
 actor.items.push(ability("Dual Technique","dual-technique",[],5));assert.equal(dualWieldPlan(actor,"a").penalty,0);
 actor.items.push(ability("Twin Strike","twin-strike",[],3));assert.equal(dualWieldPlan(actor,"b").twin,true);
 off.system.usage="1H#";assert.equal(dualWieldPlan(actor,"a"),null);
 off.system.usage="1H";off.system.reqstr=21;assert.equal(dualWieldPlan(actor,"a"),null);
});

test("dual attack card locks opponent, applies -2 twice, permits second after first resolved, no duplicated follow-up",async()=>{
  const {flow,hooks}=await loadRollAndFlow();
  const spy=scripted([[3,4],[2,3]]);
  const a={id:"a",name:"Left Sword",type:"weapon",system:{equip:true,usage:"1H",reqstr:8,category:"sword",checkbase:6,power:8,totalcvalue:10,powertable:p(),_accParts:[{label:"Base",value:6}]}};
  const b={id:"b",name:"Right Sword",type:"weapon",system:{equip:true,usage:"1H",reqstr:8,category:"sword",checkbase:7,power:8,totalcvalue:10,powertable:p(),_accParts:[{label:"Base",value:7}]}};
  const items=[skill,ability("Dual Wielding","dual-wielding"),a,b];
  items.get=id=>items.find(i=>i.id===id);
  const actor={id:"actor",name:"Dancer",type:"character",isOwner:true,items,system:{equipSlots:{mainHand:"a",offHand:"b"}},flags:{},getFlag:()=>null};
  const opponent={id:"enemy-t",actor:{id:"enemy",name:"Enemy"},document:{name:"Enemy"}};
  const messages=[]; const warn=[];
  globalThis.ui={notifications:{warn:m=>warn.push(m),error:m=>assert.fail(m)}};
  globalThis.game={user:{id:"user",name:"Dancer",targets:new Set([opponent])},users:[],actors:new Map([[actor.id,actor]]),messages:{get:id=>messages.find(m=>m.id===id),get contents(){return messages}},settings:{get:()=>"publicroll"},i18n:{localize:s=>s,has:()=>false}};
  globalThis.canvas={scene:{id:"scene"},tokens:{controlled:[],get:id=>id===opponent.id?opponent:null}};
  globalThis.ChatMessage={getSpeaker:()=>({actor:actor.id}),applyRollMode(){},create:async data=>{
    const msg={...data,id:`msg-${messages.length}`,isOwner:true,isContentVisible:true,getFlag:(s,key)=>msg.flags?.[s]?.[key],setFlag:async(s,k,v)=>msg.update({[`flags.${s}.${k}`]:v}),update:async patch=>{for(const [k,v] of Object.entries(patch)){const keys=k.split(".");let obj=msg;for(const part of keys.slice(0,-1))obj=obj[part]??={};obj[keys.at(-1)]=v;}return msg;}};
    messages.push(msg);return msg;
  }};
  const m=await flow.postAttackCard(actor,{itemId:"a"});
  assert.match(m.content,/Dual Wielding/);
  const click=async(msg,ac)=>{
    let cb;const btn={dataset:{ac},disabled:false,addEventListener:(_,fn)=>{cb=fn}};
    const root={querySelector:s=>s==="[data-sw25-ac]"?{}:null,querySelectorAll:()=>[btn]};
    hooks.renderChatMessageHTML.forEach(fn=>fn(msg,root));
    assert.ok(cb);await cb({preventDefault(){}});
  };
  await click(m,"dual");
  const flag=m.getFlag("sw25-ce","attack");
  assert.equal(flag.state.acc.mod,4);assert.match(m.content,/Dual Wielding.*first attack/);
  assert.deepEqual(flag.lockedTarget,{id:"enemy-t",sceneId:"scene",name:"Enemy"});
  await click(m,"accuracy");
  // Mock an observed miss result for the first attack (tie or higher).
  const acc=messages.find(x=>x.getFlag("sw25-ce","attackRoll")?.kind==="accuracy");
  await ChatMessage.create({flags:{"sw25-ce":{attackRoll:{kind:"evasion",cardId:m.id,accMsgId:acc.id,actorId:"enemy",tokenId:"enemy-t",who:"Enemy",roll:{dice:[6,5],natural:11,total:30}}}}});
  await click(m,"dual-second");
  const two=messages.find(x=>x.getFlag("sw25-ce","attack")?.dualParent===m.id);
  assert.ok(two);assert.equal(two.getFlag("sw25-ce","attack").state.acc.mod,5);
  assert.equal(two.getFlag("sw25-ce","attack").damage.pt[13],4,"no damage penalty");
  assert.deepEqual(two.getFlag("sw25-ce","attack").lockedTarget,flag.lockedTarget);
  await click(two,"accuracy");
  await click(m,"dual-second");
  assert.equal(messages.filter(x=>x.getFlag("sw25-ce","attack")?.dualParent===m.id).length,1);
  assert.equal(spy.count,2);
});

test("physical Critical Ray is read at damage time and only its tagged technique effect is consumed",async()=>{
 const {flow}=await loadRollAndFlow();const spy=scripted([[2,4],[5,6]]);
 const pt=p(); // This card's earlier snapshot did not have Critical Ray.
 const sword={id:"s",name:"Sword",type:"weapon",system:{power:8,category:"sword",powertable:pt,cvalue:10,totalcvalue:10}};
 const effects=[
   {id:"native",disabled:false,flags:{},changes:[{key:"system.cr",value:"1"}]},
   {id:"ray",disabled:false,flags:{"sw25-ce":{techniqueEffect:{slug:"critical-ray"}}},changes:[{key:"system.cr",value:"2"}]}
 ];
 const consumed=[];
 const actor={id:"actor",name:"Hero",type:"character",isOwner:true,items:new Map([["s",sword]]),effects,system:{cr:3,attributes:{}},deleteEmbeddedDocuments:async(_,ids)=>consumed.push(...ids)};
 globalThis.ui={notifications:{warn:()=>{},error:m=>assert.fail(m)}};
 globalThis.game={user:{id:"user",name:"Hero",targets:[]},users:[],actors:new Map([[actor.id,actor]]),messages:{get:()=>null,contents:[]},settings:{get:()=>"publicroll"},i18n:{has:()=>false}};
 globalThis.canvas={tokens:{controlled:[]}};
 globalThis.ChatMessage={getSpeaker:()=>({actor:actor.id}),applyRollMode(){},create:async data=>({id:"damage",...data})};
 let msg=await flow.postDamageCard(actor,{itemId:"s",state:{name:"Sword"},damage:{kind:"physical",type:"power",formula:"2d6",pt:pt,label:"K8"}});
 let chain=msg.flags["sw25-ce"].dmgcard.chain;
 assert.equal(chain.rolls[0].total,9);assert.deepEqual(consumed,["ray"]);assert.equal(chain.pending,false);
 sword.system.category="gun"; // even if a stale CR is visible in actor stats, a gun's magic damage doesn't use it.
 msg=await flow.postDamageCard(actor,{itemId:"s",state:{name:"Gun"},damage:{kind:"magic",type:"power",formula:"2d6",pt:pt,label:"K8"}});
 chain=msg.flags["sw25-ce"].dmgcard.chain;
 assert.equal(chain.rolls[0].total,11);assert.deepEqual(consumed,["ray"]);assert.equal(spy.count,2);
});
test("NPC attack declaration and public rolls contain no fixed stats or formulas; GM-only damage still uses Apply",async()=>{
 const {flow}=await loadRollAndFlow();
 const spy=scripted([[4,3],[5,4]]);
 const actor={id:"npc",name:"Bee",type:"monster",isOwner:true,items:new Map(),system:{sb:{},sbView:{parts:[{name:"Stinger",accuracy:{fixed:19},damage:"2d+12"}]}}};
 let messages=[];
 globalThis.game={user:{id:"gm",isGM:true,targets:[]},users:[{id:"gm",isGM:true}],actors:new Map([[actor.id,actor]]),messages:{get:id=>messages.find(m=>m.id===id),get contents(){return messages}},settings:{get:()=>"publicroll"}};
 globalThis.canvas={scene:{id:"s"},tokens:{controlled:[]}};
 globalThis.ui={notifications:{warn:x=>assert.fail(x)}};
 globalThis.ChatMessage={getSpeaker:()=>({actor:actor.id}),getWhisperRecipients:()=>[{id:"gm"}],applyRollMode:(data,mode)=>{if(mode==="gmroll")data.whisper=["gm"]},create:async data=>{
  const msg={...data,id:"m"+messages.length,isOwner:true,isContentVisible:true,getFlag:(s,k)=>msg.flags?.[s]?.[k],async setFlag(s,k,v){msg.flags[s][k]=v;}};
  messages.push(msg);return msg;
 }};
 const m=await flow.postAttackCard(actor,{partIndex:0});
 assert.doesNotMatch(JSON.stringify(m),/2d\+12|Standard Value|2d6 \+ 12/);
 assert.equal(m.flags["sw25-ce"].attack.state.acc,null);assert.equal(m.flags["sw25-ce"].attack.damage,null);
 await flow.onAccuracy(m);assert.equal(spy.count,1);
 const detail=messages[1],publicCheck=messages[2];assert.deepEqual(detail.whisper,["gm"]);assert.ok(detail.rolls?.length);assert.equal(detail.flags,undefined);assert.deepEqual(publicCheck.whisper,[]);assert.equal(publicCheck.rolls,undefined);
 assert.doesNotMatch(publicCheck.content,/Standard Value|2d6|4 \+ 3/);
 assert.deepEqual(publicCheck.flags["sw25-ce"].attackRoll.roll.dice,[]);
 await flow.onDamage(m);assert.equal(spy.count,2);
 const damage=messages[3],publicDamage=messages[4];assert.deepEqual(damage.whisper,["gm"]);assert.match(damage.content,/sw25-dc-panel/);
 assert.equal(publicDamage.rolls,undefined);assert.equal(publicDamage.flags,undefined);assert.doesNotMatch(publicDamage.content,/2d6|Damage bonus|sw25-dc-panel/);
});
test("Healing Potion Power 20, dice 3 + 1: two recovered points, zero critical hits",async()=>{
 const {roll}=await loadRollAndFlow();
 const chain=roll.advancePowerChain(roll.createPowerChain("2d6",p(20,13,0),{}),[3,1]);
 const r=roll.summarizePowerChain(chain);
 assert.equal(r.rawPowerResult,2);assert.deepEqual(r.eachPowerResult,[2]);assert.equal(r.powerResult,2);
 assert.equal(r.rollCount,0);assert.equal(chain.pending,false);
});
