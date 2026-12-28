import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as C from "../module/rules/character-rules.mjs";
import { ensureDefaultChecks } from "../module/rules/character-checks.mjs";
const skill=(name,lvl,table="A",type="fighterskill",extra={})=>({type:"skill",name,system:{skilllevel:lvl,skilltype:type,exptable:table,...extra}});
const armor=(name,reqstr,pp,category="nonmetalarmor",notes="")=>({type:"armor",name,system:{equip:true,reqstr,pp,category,rank:"B"},flags:{"sw25-ce":{data:{notes}}}});
const weapon=(name,reqstr,usage="1H",category="sword")=>({type:"weapon",name,system:{equip:true,reqstr,usage,category,rank:"B",type:"other"}});
const race=(name,rules=[],restricted="None.")=>({name,type:"race",system:{rules,restricted}});
const feat=(name,featLevel,extra={})=>({name,type:"combatability",system:{featSource:"slot",featLevel,...extra}});
const attrs=({dex=12,agi=12,str=12,vit=12,int=17,mnd=14,totalexp=4500}={})=>({attributes:{totalexp,useexp:2222,advlevel:{value:15},mglevel:{value:15}},abilities:Object.fromEntries(Object.entries({dex,agi,str,vit,int,mnd}).map(([k,v])=>[k,{valuebase:v,racevalue:0}]))});
test("cumulative XP uses exact shared table and ignores stale stored stats",()=>{
  assert.equal(C.cumulativeClassXp("A",3),3500);
  assert.equal(C.cumulativeClassXp("B",10),22000);
  const items=[skill("Sorcerer",2,"A","magicuserskill"),skill("Sage",1,"B","otherskill")];
  const s=attrs();
  for(let i=0;i<2;i++){const p=C.previewCharacter(s,items);assert.deepEqual([p.xpSpent,p.xpRemaining,p.advLevel,p.magicLevel],[2500,2000,2,2]);}
  assert.equal(s.attributes.useexp,2222,"preview does not mutate native sources");
});
test("noncaster MP is Spirit, Grassrunner starts at zero; Fluorite rules add only once",()=>{
  const s=attrs({vit:12,mnd:19});
  assert.equal(C.previewCharacter(s,[skill("Fighter",2)]).mp,19);
  assert.equal(C.previewCharacter(s,[race("Grassrunner"),skill("Scout",2,"B","otherskill")]).mp,0);
  const items=[race("Fluorite",[{key:"mp.bonus",mode:"add",value:15},{key:"defense.bonus",mode:"add",value:2}]),skill("Priest",2,"A","magicuserskill"),armor("Hard Leather",13,4),armor("Round Shield",8,1,"shield")];
  const p=C.previewCharacter(s,items);
  assert.deepEqual([p.hp,p.mp,p.defense,p.evasion],[18,40,7,0]);
  assert.equal(C.previewCharacter(s,items).mp,40);
});
test("equipped rule ability score propagates to preview and spell power; unequip reverses",()=>{
  const s=attrs();
  const ring={name:"Intelligence ring",type:"accessory",system:{equip:true,rules:[{key:"ability.int.bonus",mode:"add",value:1}]}};
  const items=[skill("Sorcerer",2,"A","magicuserskill"),ring];
  let p=C.previewCharacter(s,items);
  assert.equal(p.abilities.int.value,18); assert.equal(p.magicPower.sc,5);
  ring.system.equip=false;
  p=C.previewCharacter(s,items);
  assert.equal(p.abilities.int.value,17); assert.equal(p.magicPower.sc,4);
});
test("legacy explicit non-evasion class stays with warning; default RAW excludes it",()=>{
  const sorcerer=skill("Sorcerer",2,"A","magicuserskill");
  const s=attrs(); const items=[sorcerer];
  assert.equal(C.previewCharacter(s,items).evasion,0);
  s.dodgeskill="Sorcerer";
  let p=C.previewCharacter(s,items);
  assert.equal(p.evasion,4); assert.ok(p.warnings.some(w=>w.id==="evasion-class"));
  assert.equal(C.chooseEvasionClass(items,"Sorcerer",{retainLegacy:false}).item,null);
  assert.equal(C.chooseEvasionClass([skill("Fighter",2)],"-").item,null);
});
test("Fencer half strength and Battle Dancer armor/shield checks are class specific",()=>{
  const ab=C.baseAbilities(attrs());
  const fencer=skill("Fencer",2,"B");
  const e=C.validateEquipment([fencer,weapon("Rapier",8),armor("Soft Leather",7,3),armor("Buckler",1,0,"shield")],ab);
  assert.equal(e.filter(x=>x.id.startsWith("equip-str-")).length,2);
  const dancer=skill("Battle Dancer",2);
  assert.ok(C.validateEquipment([dancer,armor("Soft Leather",7,3),armor("Round Shield",8,1,"shield")],ab).some(x=>x.id.startsWith("equip-armor")));
  assert.equal(C.validateEquipment([dancer,armor("Cloth Armor",1,2,"nonmetalarmor","Grapplers may equip")],ab).length,0);
  assert.ok(C.validateEquipment([skill("Fighter",2),weapon("Great Sword",10,"2H"),armor("Buckler",1,0,"shield")],ab).some(x=>x.id==="hands-conflict"));
});
test("native gear category identifies a gun even when type is 'other'",()=>{
  const items=[skill("Fighter",2),skill("Marksman",1,"B"),weapon("Gun",1,"1H","gun")];
  assert.ok(!C.validateEquipment(items,C.baseAbilities(attrs())).some(i=>i.id.startsWith("equip-class-")));
});
test("feat slot validation catches stale, duplicate and unmet concrete prerequisites",()=>{
  const items=[skill("Fighter",2),feat("Power Strike I",1),feat("Power Strike I",3),feat("Additional Songs I",1,{cond:"Bard Level 1+"}),feat("Repeated Strike I",1),weapon("Mallet",5)];
  const e=C.validateFeats(items);
  for (const prefix of ["feat-level-","feat-duplicate-","feat-slot-","feat-prereq-","feat-use-"]) assert.ok(e.some(i=>i.id.startsWith(prefix)),prefix);
  assert.ok(C.validateFeats([skill("Bard",1,"B","otherskill"),feat("Additional Songs I",1,{cond:"Bard Level 1+"})]).every(i=>i.severity!=="error"));
});
test("class restrictions and pending grant choices surface without inventing missing choices",()=>{
  const c=skill("Enhancer",1,"B","otherskill",{autoFeats:[{choose:"technique",options:["gazelle-feet"],level:1}]});
  const issues=C.validateClasses([race("Fluorite",[],"Fluorites cannot become Enhancers."),c]);
  assert.ok(issues.some(i=>i.id==="class-race-enhancer" && i.severity==="error"));
  assert.ok(issues.some(i=>i.id==="class-choice-enhancer" && i.severity==="warn"));
});
test("new Shadow racial Willpower is +4; old manually configured check remains exactly +4",()=>{
  const s=attrs({mnd:11});
  const items=[race("Shadow"),skill("Fencer",2,"B")];
  assert.equal(C.previewCharacter(s,items).willpower,7);
  const check={type:"check",name:"Willpower",system:{checkskill:"adv",checkabi:"mnd",checkmod:4}};
  assert.equal(C.previewCharacter(s,[...items,check]).willpower,7);
  assert.equal(C.racialWillpowerBonus(s,items,{managed:false}),0);
  assert.equal(C.racialWillpowerBonus(s,items,{managed:true}),4);
});
test("Foundry actor and builder entry points call shared rules and preserve the staged reprepare order",()=>{
  const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const actor=read("module/documents/actor.mjs");
  assert.match(actor,/const totals = classTotals\(this.items\)/);
  assert.match(actor,/attributes\.useexp = totals\.xpSpent/);
  assert.match(actor,/baseVitals\(systemData, this.items, systemData.abilities, totals\)/);
  assert.match(actor,/sw25ApplyAbilityTargets\(systemData\);[\s\S]+item\._prepareSkillData\(item, this\)/);
  const main=read("module/sw25.mjs");
  assert.match(main,/characterRules = \{ \.\.\.CharacterRules, applyRace, equipToSlot, slotAccepts, unequipItem, ensureDefaultChecks \}/);
  assert.match(main,/options\?\.sw25SkipDefaultChecks/);
  assert.match(read("module/rules/race.mjs"),/options\?\.sw25SkipRaceApply/);
});

test("default check API preserves configured checks, is concurrent-idempotent, requires owner, skips NPCs", async()=>{
  const actor={type:"character",isOwner:true,items:[{name:"SW25.Config.ResMnd",type:"check",system:{checkmod:4}}], calls:0,
    async createEmbeddedDocuments(type,data){this.calls++; this.items.push(...data); return data;}};
  const opts={localize:k=>k,user:{isGM:false}};
  await Promise.all([ensureDefaultChecks(actor,opts),ensureDefaultChecks(actor,opts)]);
  assert.equal(actor.calls,1); assert.equal(actor.items.length,4); assert.equal(actor.items[0].system.checkmod,4);
  await ensureDefaultChecks(actor,opts); assert.equal(actor.calls,1);
  await assert.rejects(()=>ensureDefaultChecks({...actor,isOwner:false},opts),/permission/);
  assert.deepEqual(await ensureDefaultChecks({type:"npc"},opts),[]);
});

test("explicit feat level requirements distinguish Adventurer, class alternatives and wizard groups",()=>{
  const items=[skill("Fighter",5),skill("Sorcerer",9,"A","magicuserskill"),skill("Priest",6,"A","magicuserskill")];
  const q=cond=>C.featPrerequisiteStatus(feat("Test",1,{cond}),items);
  for(const req of ["Adv. Level 9+","Adventurer Level 5 or higher","Wizard-type class Level 9+","2 Wizard-type classes Level 6+","Fighter or Grappler class level 5 or higher","Fighter/Grappler Level 5+","Fighter, Grappler or Fencer class level 5 or higher","Fighter, Grappler, or Fencer class level 5 or higher"]) assert.equal(q(req).eligible,true,req);
  for(const req of ["Adv. Level 11+","2 Wizard classes Lvl 10+","Grappler Level 1+","[Power Strike II], Fighter Level 15+"]) assert.equal(q(req).eligible,false,req);
  assert.equal(q("[Dual Wielding]").review,true);
  assert.equal(q("Homebrew class Level 7+").review,true);
  assert.equal(C.featPrerequisiteStatus(feat("Future slot",11),items).eligible,false);
});
test("future racial/feat slots cannot contribute to actor rules",()=>{
  const rule={key:"defense.bonus",mode:"add",value:12};
  const future=feat("Future",7,{rules:[rule]});
  const locked=feat("Wizard requirement",3,{rules:[rule],cond:"Wizard-type class Level 9+"});
  assert.equal(C.previewCharacter(attrs(),[skill("Fighter",5),future,locked]).defense,0);
  assert.equal(C.featPrerequisiteStatus({type:"raceability",flags:{"sw25-ce":{raceLevel:6}}},[skill("Fighter",5)]).eligible,false);
});
