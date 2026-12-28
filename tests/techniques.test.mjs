import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../module/rules/techniques.mjs";
import * as E from "../module/rules/technique-effects.mjs";
import {TECHNIQUE_REGISTRY as registry} from "../module/data/technique-registry.mjs";
import {prepareStatBlock} from "../module/rules/statblock.mjs";
let idx=0;
const res=(selector,q)=>({_id:"r"+(++idx),id:"r"+idx,type:"resource",name:T.resourceLabel(selector),system:{quantity:q,resource:selector}});
const item=(name,type,slug,system={},meta=null)=>({_id:"i"+(++idx),id:"i"+idx,uuid:"Actor.a.Item.i"+idx,name,type,system,flags:{[T.SYS]:{...(slug?{slug}:{}),...(meta?{technique:meta}:{})}}});
const actor=(items=[],state={},base={})=>({uuid:"Actor.a",id:"a",name:"Actor",type:"character",system:{mp:{value:20,max:20},hp:{value:18,max:25},...base},items,flags:{[T.SYS]:{techniqueState:state}}});
const combat=(round=1,turn=2)=>({id:"c",round,turn});
const calc=(a,i,opts={},extra={})=>T.resolutionPlan({actor:a,item:i,options:opts,combat:combat(),worldTime:100,...extra});
const change=(key,value)=>({key,value});
test("registry: all 308 entries are usable and authored modifier keys supported",()=>{
 assert.equal(Object.keys(registry).length,308);
 for(const [id,m] of Object.entries(registry)){
   assert.equal(m.version,1,id);assert.ok(["self","selected"].includes(m.target),id);
   for(const ch of [...(m.changes??[]),...Object.values(m.rankChanges??{}).flat(),...(m.qiChanges??[])]){
     assert.ok(Object.hasOwn(T.MODIFIER_KEYS,ch.key),id+" "+ch.key);
   }
 }
});
test("canonical registry only; unknown homebrew name does not inherit numeric effect",()=>{
 const canon=item("Renamed Beetleskin","enhancearts","beetleskin",{mpcost:3});
 assert.deepEqual(T.descriptionFor(canon).changes,[change("system.attributes.efppmod",2)]);
 const hb=item("Beetleskin","enhancearts",null,{mpcost:3});
 assert.equal(T.descriptionFor(hb).hasMetadata,false);
 const custom=item("Beetleskin","enhancearts","beetleskin",{mpcost:3},{version:1,target:"self",changes:[change("system.attributes.efppmod",1)]});
 assert.equal(T.descriptionFor(custom).changes[0].value,1);
});
test("Enhancer cost plan does not mutate actor and blocks insufficient MP",()=>{
 const a=actor(), i=item("Beetleskin","enhancearts","beetleskin",{mpcost:3,time:"30 seconds (3 rounds)"});
 const p=calc(a,i);
 assert.equal(p.ok,true);assert.equal(p.patch["system.mp.value"],17);assert.equal(a.system.mp.value,20);
 assert.equal(p.result.target,"self");assert.deepEqual(p.result.duration,{rounds:3});assert.equal(p.result.changes[0].value,2);
 assert.equal(calc(actor([],{}, {mp:{value:2,max:20}}),i).ok,false);
});
test("MP payment reuses native Mako Stone plan",()=>{
 const stone={id:"stone",name:"Stone",type:"consumable",system:{isMako:true,quantity:1,makoPoints:{value:2,max:2}}};
 const a=actor([stone],{}, {mp:{value:1,max:20}}),i=item("Beetleskin","enhancearts","beetleskin",{mpcost:3});
 const p=calc(a,i,{stones:["stone"]});
 assert.equal(p.ok,true);assert.equal(p.payment.fromStones,2);assert.equal(p.patch["system.mp.value"],0);
});
test("rhythm creates native resource rows; no base on natural 2; finale costs even on failure",()=>{
 const song=item("Morale","magicalsong","morale",{type:"song",upget:1,upadd:1,singpoint:13,checkskill:"Bard",checkbase:4});
 const a=actor(),p=calc(a,song,{}, {check:{total:13,failed:false}});
 assert.equal(p.resources.creates[0].system.quantity,2);assert.equal(p.resources.creates[0].system.resource.notetype,"up");
 assert.equal(p.state.sustained.slug,"morale"); assert.equal(a.items.length,0);
 const f=calc(a,song,{}, {check:{total:6,failed:true}});
 assert.equal(f.result.failed,true);assert.equal(f.resources.creates.length,0);assert.equal(f.state.lastBardAction.playing,true);
 const finale=item("Spring Breeze","magicalsong","spring-breeze",{type:"final",upcost:2,checkskill:"Bard",checkbase:4});
 assert.ok(T.techniqueCheck(finale));
 const b=actor([res(T.rhythmSelector("up"),3)]);
 const paid=calc(b,finale,{}, {check:{total:6,failed:true}});
 assert.equal(paid.ok,true);assert.equal(paid.resources.updates[0]["system.quantity"],1);
 assert.equal(paid.state.lastBardAction.type,"final");assert.equal(paid.result.powerResult,"magicDamage");
 assert.equal(calc(a,finale,{}, {check:{total:15,failed:false}}).ok,false);
});
test("Alchemy all-or-nothing cards; rank effects, major roll, no 2nd action",()=>{
 const i=item("Paralyze Mist","alchemytech","paralyze-mist",{green:1,aux:true,checkskill:"Alchemist",checkbase:5});
 const a=actor([res(T.cardSelector("green","a"),2)]);
 const p=calc(a,i,{rank:"a",action:"minor"});
 assert.equal(p.ok,true);assert.equal(p.resources.updates[0]["system.quantity"],1);
 assert.equal(p.result.changes[0].value,-1);
 assert.equal(T.techniqueCheck(i,{action:"minor"}),null);
 assert.ok(T.techniqueCheck(i,{action:"major"}));
 assert.equal(calc(a,i,{rank:"a",action:"major"}).ok,false);
 assert.equal(calc(actor(a.items,p.state),i,{rank:"a",action:"minor"}).ok,false);
 const both=item("Mixed","alchemytech","homebrew",{red:1,green:1,aux:true});
 const fail=calc(a,both,{rank:"a",action:"minor"});assert.equal(fail.ok,false);assert.equal(a.items[0].system.quantity,2);
});
test("Native quantities support multiple matching stacks, no negative / partial spend",()=>{
 const selector=T.cardSelector("green","a"),rows=[res(selector,2),res(selector,3)];
 const p=T.resourcePlan(rows,[{selector,delta:-4}]);assert.equal(p.ok,true);assert.deepEqual(p.updates.map(u=>u["system.quantity"]),[0,1]);
 assert.equal(T.resourcePlan(rows,[{selector,delta:-6}]).ok,false);assert.equal(T.resourceSetPlan(rows,selector,-1).ok,false);
});
test("Tactician Edge cannot be spent below zero; gain staged only on legal application; rank progression",()=>{
 const i=item("Surging Offense I","tactics","surging-offense-i",{type:"drum",rank:1,line:"attack",get:1,cost:0});
 const a=actor(),p=calc(a,i);
 assert.equal(p.ok,true);assert.equal(p.result.pendingEdge,1);assert.equal(p.resources.creates.length,0);assert.equal(p.result.pendingTactics.rank,1);assert.equal(p.state.tactics,null);
 assert.equal(calc(actor([],p.state),i).ok,false);
 const rank2=item("Surging Offense II","tactics","surging-offense-ii-whirlwind",{type:"drum",rank:2,line:"attack",get:1});
 const prior={tactics:p.result.pendingTactics};
 assert.equal(calc(actor([],prior),rank2,{}, {combat:combat(2)}).ok,true);
 assert.equal(calc(actor([],prior),rank2,{}, {combat:combat(3)}).ok,false);
 const different=item("Defense II","tactics","defense-test",{type:"drum",rank:2,line:"defense"});
 assert.equal(calc(actor([],prior),different,{}, {combat:combat(2)}).ok,false);
 const m=item("Careful Guard","tactics","careful-guard-i",{type:"camp",cost:3});
 assert.equal(calc(actor([res(T.edgeSelector(),2)]),m).ok,false);
 assert.equal(calc(actor(),i,{}, {combat:null}).ok,false);
});
test("Geomancer Qi register, same-turn guard, repeated maintained results and daily metadata",()=>{
 const qi=T.qiSelector("chi"), a=actor([res(qi,4)],{geograph:{caps:{chi:4,ten:3,jin:3}}});
 const i=item("Healing Earth","phasearea","earthly-domain-healing-earth",{type:"chi",mincost:1,maxcost:4});
 const p=calc(a,i,{qi:3});assert.equal(p.ok,true);assert.equal(p.result.instant.hp,6);assert.equal(p.resources.updates[0]["system.quantity"],1);
 assert.equal(p.state.aspects[T.slugOf(i)].qi,3);assert.equal(p.state.daily[T.slugOf(i)],0);
 assert.equal(calc(actor(a.items,p.state),i,{qi:1}, {combat:combat(2)}).ok,false);
 const no=calc(actor([res(qi,4)]),i,{qi:3});assert.equal(no.ok,false);
 const drain=item("Mana Break","phasearea","heavenly-domain-mana-break",{type:"ten",mincost:2,maxcost:4});
 const d=calc(actor([res(T.qiSelector("ten"),3)],{geograph:{caps:{chi:4,ten:3,jin:3}}}),drain,{qi:2});
 assert.equal(d.ok,true);assert.equal(d.result.instant.mpDrain,4);
});
test("Dark Hunter dice costs and conditional forms",()=>{
 const i=item("Roar","essenceweave","type-infusion-roar",{hpcost:"1d"});
 assert.equal(T.hpFormula("1d").formula,"1d6");assert.equal(T.cappedHpCost(12,T.hpFormula("2d(9)")),9);
 assert.equal(calc(actor(),i).ok,false);assert.equal(calc(actor(),i,{}, {hpRoll:4}).patch["system.hp.value"],14);
 const r=item("Attack Obstruction","ridingtrick","attack-obstruction",{constant:true});
 assert.equal(calc(actor(),r).ok,false);assert.equal(calc(actor([],{mounted:"Horse"}),r).ok,true);
});
test("Effect data native changes + optional rings + same group refresh; durations expire caster turn",()=>{
 const i=item("Beetleskin","enhancearts","beetleskin",{mpcost:3}),a=actor();
 const r=calc(a,i).result,d=E.techniqueEffectData({item:i,actor:a,result:r,combat:combat(),worldTime:100,cardId:"m",ringEnabled:false});
 assert.deepEqual(d.changes,[{key:"system.attributes.efppmod",mode:2,value:"2",priority:20}]);
 assert.equal(d.system.changes[0].type,"add");assert.equal(d.transfer,false);assert.equal(d.statuses[0],"sw25-technique-beetleskin");
 assert.equal(d.flags["status-effects-rings"],undefined);
 const ring=E.techniqueEffectData({item:i,actor:a,result:r,combat:combat(),worldTime:100,cardId:"m",ringEnabled:true,ringColor:"#123456"});
 assert.equal(ring.flags["status-effects-rings"].color,"#123456");assert.equal(ring.flags["status-effects-rings"].forceShow,undefined);
 assert.equal(E.replacementEffects([ring],d).length,1);
 assert.equal(T.effectExpired(E.techniqueEffect(d),{combat:combat(4,1),worldTime:200}),false);
 assert.equal(T.effectExpired(E.techniqueEffect(d),{combat:combat(4,2),worldTime:200}),true);
});
test("Statblock derived overlay applies selected part only, leaves stored source unchanged",()=>{
 const i=item("Paralyze Mist","alchemytech","paralyze-mist",{green:1,aux:true});
 const a=actor([res(T.cardSelector("green","a"),1)]);
 const r=calc(a,i,{action:"minor",rank:"a"}).result;
 const e=E.techniqueEffectData({item:i,actor:a,result:r,part:1,combat:combat(),worldTime:100,targetType:"monster",outcome:"temporary"});
 const raw={parts:[{name:"A",evasion:{value:3}},{name:"B",evasion:{value:4}}]};
 const view=E.applyTechniqueStats(prepareStatBlock(raw),[e]);
 assert.equal(view.parts[0].evasion.value,3);assert.equal(view.parts[1].evasion.value,3);assert.equal(view.parts[1].evasion.fixed,10);assert.equal(raw.parts[1].evasion.value,4);
 assert.equal(e.duration.units,"rounds");assert.equal(e.duration.value,1);
});
test("Battle and sleep resets do not restore MP, HP, or consumed cards; daily separate",()=>{
 const items=[res(T.rhythmSelector("up"),2),res(T.edgeSelector(),3),res(T.cardSelector("red","a"),1),res(T.qiSelector("ten"),2)];
 const a=actor(items,{daily:{test:0},geograph:{caps:{ten:3}},aspects:{x:{}}});
 const p=T.resetPreview(a,"battle");assert.equal(p.resources.updates.length,2);assert.equal(p.state.daily.test,0);assert.ok(p.state.geograph);
 const sleep=T.resetPreview(a,"sleep");assert.equal(sleep.resources.updates.length,3);assert.equal(sleep.state.geograph,null);assert.deepEqual(sleep.state.aspects,{});assert.equal(sleep.state.daily.test,0);
 assert.deepEqual(T.resetPreview(a,"day").state.daily,{});
});
test("Healing/MP Finale missing legacy powerskill uses Bard + Spirit and native Bard power effects",()=>{
 const bard=item("Bard","skill",null,{skilllevel:3,dedicated:true});
 const a=actor([bard],{}, {abilities:{mnd:{value:22,efmodify:0}},_abilitiesPrepared:true,attributes:{efmspwmod:1}});
 const i=item("Blue Moon Light","magicalsong","blue-moon-light",{powerskill:"",powerabi:"",powerbase:0,powermod:0});
 assert.equal(T.bardicPower(a,i),8);
 const configured=item("Winter's Chill","magicalsong","winters-chill",{powerskill:"Bard",powerabi:"mnd",powerbase:7});
 assert.equal(T.bardicPower(a,configured),7);
});

test("major Essence Weaving uses Mental Power and its SAME natural 2d6 for capped HP cost; fumble costs zero",()=>{
 const skill={type:"skill",name:"Dark Hunter",system:{skilllevel:3}};
 const a=actor([skill],{}, {_abilitiesPrepared:true,abilities:{mnd:{value:12,mod:2}},attributes:{efewckmod:0}});
 const i=item("Soul Tethers Hands I","essenceweave","soul-tethers-hands-i",{main:true,hpcost:"2d(9)",checkskill:"",checkabi:"",applycheck:"-"});
 const check=T.techniqueCheck(i,{},a);
 assert.equal(check.hpFromCheck,true);assert.equal(check.base,5);
 const success=calc(a,i,{}, {check:{total:16,natural:11,failed:false},hpRoll:3});
 assert.equal(success.ok,true);assert.equal(success.patch["system.hp.value"],9);
 const fumble=calc(a,i,{}, {check:{total:7,natural:2,failed:true},hpRoll:8});
 assert.equal(fumble.ok,true);assert.equal(fumble.result.failed,true);assert.equal(fumble.patch["system.hp.value"],undefined);
 assert.equal(calc(a,i,{}, {hpRoll:5}).ok,false);
});
test("nonstandard homebrew costs cannot silently become free or bypass payment with GM context override",()=>{
 const i=item("Homebrew","essenceweave",null,{aux:true,hpcost:"1d8"});
 assert.equal(calc(actor(),i,{}, {hpRoll:3}).ok,false);
 assert.equal(calc(actor(),i,{override:true}, {hpRoll:3}).ok,false);
});
test("Evocations use preparation without check; Dispel Needle preserves rank-specific RAW exceptions",()=>{
 const prep=item("Initiative Boost","alchemytech","initiative-boost",{red:1,prep:true,checkskill:"Alchemist",checkbase:4});
 const a=actor([res(T.cardSelector("red","a"),2)]);
 assert.equal(T.techniqueCheck(prep,{action:"prep",rank:"a"}),null);
 const registered=calc(a,prep,{action:"prep",rank:"a"});assert.equal(registered.ok,true);
 assert.equal(calc(actor(a.items,registered.state),prep,{action:"prep",rank:"a"}).ok,false);
 assert.equal(calc(actor(a.items,registered.state),prep,{action:"major",rank:"a"},{check:{total:10,failed:false}}).ok,true);
 assert.equal(calc(a,prep,{action:"minor",rank:"a"}).ok,false);
 const needle=item("Dispel Needle","alchemytech","dispel-needle",{black:1,aux:true,checkskill:"Alchemist",checkbase:5});
 const b=actor([res(T.cardSelector("black","a"),1),res(T.cardSelector("black","s"),1),res(T.cardSelector("black","ss"),1)]);
 assert.equal(T.techniqueCheck(needle,{action:"minor",rank:"a"}),null);
 assert.equal(calc(b,needle,{action:"minor",rank:"a"}).result.allowEffect,false);
 assert.equal(T.techniqueCheck(needle,{action:"minor",rank:"s"}).fixed,2);
 assert.equal(T.techniqueCheck(needle,{action:"minor",rank:"ss"}).base,5);
 assert.equal(T.techniqueCheck(needle,{action:"major",rank:"s"}).base,7);
 assert.equal(T.techniqueCheck(needle,{action:"major",rank:"ss"}).base,9);
});
