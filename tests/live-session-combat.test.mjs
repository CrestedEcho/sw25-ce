import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { weaponCritValue, weaponClassCritMod } from "../module/rules/crit-value.mjs";
import { pcWeaponBattle, weaponCardRow } from "../module/rules/weapon-battle.mjs";
import { POWER_TABLE } from "../module/data/power-table.mjs";
import { powerRollRow } from "../module/rules/power-lookup.mjs";
import { powerButtonHTML, powerRowHTML, weaponPowerButton } from "../module/rules/power-table-ui.mjs";
import { damageBreakdown,damageCardHTML } from "../module/rules/damage-card.mjs";
import { rollSpellDamage } from "../module/rules/spell-power.mjs";
import { defaultWeaponClass } from "../module/rules/class-pick.mjs";

const pt=(power=8,crit=10,bonus=4)=>{const t=Array(21).fill(0);t[0]=power;t[1]=crit;t[13]=bonus;return t;};
async function roller(pairs,journal={}){
 const src=readFileSync(new URL("../module/helpers/powerroll.mjs",import.meta.url),"utf8").replace(/import \{ rpt \} from "\.\.\/sw25\.mjs";/,`const rpt=${JSON.stringify(journal)};`)
 .replace("../rules/power-lookup.mjs",new URL("../module/rules/power-lookup.mjs",import.meta.url).href)
 .replace("../rules/crit-value.mjs",new URL("../module/rules/crit-value.mjs",import.meta.url).href);
 const file=join(mkdtempSync(join(tmpdir(),"sw25-power-audit-")),"roll.mjs");writeFileSync(file,src);
 const q=[...pairs]; globalThis.Roll=class{constructor(f){this.f=f;}async evaluate(){const n=Number(this.f.split("d")[0]);const d=n===2&&q.length?q.shift():Array(n).fill(1);this.terms=[{results:d.map(result=>({result}))}];this.result=d.reduce((a,b)=>a+b,0);return this;}};
 return (await import(file)).powerRoll;
}

test("Playtest Rapier K8 C10, Battle Dancer: sheet and damage table agree with/without Aimed Attack; Fencer separately",()=>{
 const rapier={type:"weapon",system:{category:"sword",power:8,cvalue:10,checkskill:""}};
 const battleDancer={name:"Battle Dancer",type:"skill",system:{skilllevel:2},flags:{"sw25-ce":{slug:"battle-dancer",data:{classSkills:[{check:"accuracy",limit:["melee","wrestling","thrown"]}]}}}};
 // Actor preparation fills a blank attack class from the best eligible warrior class. The exact fixture's name is Battle Dancer.
 const picked=defaultWeaponClass([battleDancer],rapier);
 assert.equal(picked?.name,"Battle Dancer");
 const bdClass=picked.name;
 const cls={classes:[{name:"Fencer",attackOnly:true,critMod:-1}]};
 for(const [name,aimed,expected] of [[bdClass,false,10],[bdClass,true,11],["Fencer",false,9],["Fencer",true,10]]){
  const rules={classes:[...cls.classes,...(aimed?[{name:"Aimed Attack I",attackOnly:false,critMod:1}]:[])]};
  const total=weaponCritValue(10,0,weaponClassCritMod(rules,name));
  const b=pcWeaponBattle({...rapier.system,checkskill:name,totalcvalue:total,powertable:pt(8,10)});
  assert.equal(b.crit,expected);
  assert.equal(b.pt[1],expected);
  assert.equal(weaponCardRow({name:"Rapier",system:rapier.system},b).crit,expected);
 }
 assert.equal(weaponCritValue(10,-10,0),8);
 assert.equal(weaponCritValue(10,3,0),13);
});
test("initial snake eyes = zero damage, no bonuses or on-hit application; 50 XP, even with lethal/critical ray mods",async()=>{
 const roll=await roller([[1,1]]);
 const t=pt();t[16]=2;t[17]=3;t[15]=5;
 const r=await roll("2d6",t);
 assert.equal(r.powerResult,0);assert.equal(r.fumble,1);assert.equal(r.fumbleXP,50);
 assert.equal(r.rollCount,0);assert.equal(r.powerRolls[0].total,2);
 const breakdown=damageBreakdown({rolls:r.powerRolls,bonus:9,fumble:true});
 assert.equal(breakdown.lines.some(l=>l.bonus),false);
 const html=damageCardHTML({name:"Rapier",total:0,fumble:true,breakdown,powerReferences:r.powerRolls});
 assert.match(html,/Fumble: natural 2.*50 XP/);assert.doesNotMatch(html,/sw25-dc-panel/);
});
test("critical snake eyes keeps prior power damage plus bonus and awards no XP (Core I p.137)",async()=>{
 const roll=await roller([[5,5],[1,1]]);
 const r=await roll("2d6",pt());
 assert.equal(r.fumble,0);assert.equal(r.fumbleXP,0);assert.equal(r.rollCount,1);
 assert.equal(r.powerResult,POWER_TABLE[8][7]+4);assert.deepEqual(r.eachPowerResult,[POWER_TABLE[8][7],0]);
});
test("blank/partial override rows and power adjustments resolve correctly and the display reports the actual source",async()=>{
 const j={8:[1,2,3,4,5,6,7,8,9,10],9:[10,11,12,13,14,15,16,17,18,19]};
 const t=pt();for(let i=3;i<=12;i++)t[i]="";t[3]=0;t[4]=42;
 let row=powerRollRow(t,{journal:j}); assert.equal(row.row[0],0);assert.equal(row.row[1],42);assert.equal(row.row[2],3);assert.equal(row.source,"mixed");
 t[20]=1;row=powerRollRow(t,{journal:j});assert.equal(row.power,9);assert.deepEqual(row.row,j[9]);assert.equal(row.source,"journal");
 const roll=await roller([[3,3]],j);const r=await roll("2d6",t);
 assert.equal(r.powerResult,13+4);assert.deepEqual(r.powerRolls[0].row,row.row);
 assert.match(weaponPowerButton(t,j),/data-sw25-power="9"/);
 assert.match(powerButtonHTML(9,{row:row.row,source:row.source,highlight:6}),/data-sw25-highlight="6"/);
 assert.match(powerRowHTML(9,row.row,row.source,6),/World Reference Power Table/);
 assert.match(powerRowHTML(9,row.row,row.source,6),/aria-current="true"/);
});
test("spell power fumble and critical-chain results retain actual looked-up row and distinction",async()=>{
 const row=POWER_TABLE[8];let q=[2];
 const failed=await rollSpellDamage({power:{rate:8},fallbackRow:row,magicPower:7},async()=>q.shift());
 assert.equal(failed.total,0);assert.equal(failed.fumbleXP,50);assert.equal(failed.rate,8);assert.deepEqual(failed.powerRow,row);
 q=[10,2];const passed=await rollSpellDamage({power:{rate:8},fallbackRow:row,magicPower:7},async()=>q.shift());
 assert.equal(passed.total,row[7]+7);assert.equal(passed.fumbleXP,0);
});
test("community K0–100 table has complete ten-cell monotone integer rows; K8/K9 match audited book examples",()=>{
 assert.equal(POWER_TABLE.length,101);
 for(const row of POWER_TABLE){assert.equal(row.length,10);for(let i=0;i<10;i++){assert(Number.isInteger(row[i])&&row[i]>=0);if(i)assert(row[i]>=row[i-1]);}}
 assert.deepEqual(POWER_TABLE[8],[0,1,2,2,3,4,4,5,6,6]);
 assert.deepEqual(POWER_TABLE[9],[0,1,2,3,3,4,4,5,6,7]);
});
