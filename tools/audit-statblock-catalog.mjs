/** Offline non-mutating compatibility audit for a directory of real Actor source exports.
 * Usage: node tools/audit-statblock-catalog.mjs PATH_TO_COMPENDIUM_SOURCE [OLD_SYSTEM_DIR]
 */
import path from "node:path";
import fs from "node:fs";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {prepareStatBlock} from "../module/rules/statblock.mjs";
import {buildStatBlockContext} from "../module/rules/statblock-sheet-data.mjs";
import {magicBlocks} from "../module/rules/sb-magic.mjs";
import {lootFor} from "../module/rules/sb-play.mjs";
const dir=process.argv[2]; if(!dir)throw Error("Pass a directory containing Actor JSON files");
const old=process.argv[3]?path.resolve(process.argv[3]):null;
const prior=old?{
  ...await import(pathToFileURL(path.join(old,"module/rules/statblock.mjs"))),
  ...await import(pathToFileURL(path.join(old,"module/rules/statblock-sheet-data.mjs"))),
  ...await import(pathToFileURL(path.join(old,"module/rules/sb-magic.mjs"))),
  ...await import(pathToFileURL(path.join(old,"module/rules/sb-play.mjs")))
}:null;
const numbers={actors:0,parts:0,multipart:0,loot:0,linkedLoot:0,uniqueSkills:0,magicBlocks:0,embeddedItems:0};
function* files(folder){for(const e of fs.readdirSync(folder,{withFileTypes:true})){const f=path.join(folder,e.name);if(e.isDirectory())yield*files(f);else if(e.isFile()&&e.name.endsWith(".json"))yield f;}}
const stableCtx=c=>({parts:c.parts.map(p=>[p.i,p.name,p.count,p.isCore,p.accuracy?.fixed,p.evasion?.fixed,p.damage,p.defense?.value,p.hp?.value,p.hpValue,p.mp?.value,p.mpValue]),vitals:c.vitals.map(v=>[v.i,v.hp,v.hpMax,v.mp,v.mpMax]),skills:c.skills.map(s=>[s.i,s.name,s.part,s.check,s.inMagic,s.gmOnly]),loot:c.loot.map(l=>[l.i,l.roll,l.item,l.price,l.materialCard,l.uuid]),resistances:c.resistances.map(r=>[r.label,r.fixed,r.formula]),role:c.roleLine});
for(const file of files(dir)){
  const doc=JSON.parse(fs.readFileSync(file,"utf8"));
  if(!["npc","monster"].includes(doc.type))continue;
  const raw=doc.system?.sb??{},before=JSON.stringify(doc);
  const view=prepareStatBlock(raw,doc.system,doc.type),ctx=buildStatBlockContext({type:doc.type,view,raw,isGM:true,img:doc.img});
  assert.equal(JSON.stringify(doc),before,`Source mutated during view preparation: ${doc.name}`);
  numbers.actors++; numbers.parts+=ctx.parts.length; if(ctx.multiPart)numbers.multipart++;
  numbers.loot+=ctx.loot.length; numbers.linkedLoot+=ctx.loot.filter(x=>x.uuid).length; numbers.uniqueSkills+=ctx.skills.length;
  numbers.magicBlocks+=magicBlocks(raw).length; numbers.embeddedItems+=(doc.items??[]).length;
  assert.equal(ctx.vitals.length,ctx.parts.length,`Missing vitals: ${doc.name}`);
  if(prior){
    const oldView=prior.prepareStatBlock(raw,doc.system,doc.type),oldCtx=prior.buildStatBlockContext({type:doc.type,view:oldView,raw,isGM:true,img:doc.img});
    assert.deepEqual(stableCtx(ctx),stableCtx(oldCtx),`Prepared stats changed: ${doc.name}`);
    // Compare the outcome of every possible normal loot total, including existing always entries.
    for(let total=2;total<=12;total++){
      const fields=rows=>rows.map(x=>[x.item,x.price,x.materialCard,x.uuid]);
      assert.deepEqual(fields(lootFor(raw.loot??[],total)),fields(prior.lootFor(raw.loot??[],total)),`Loot changed: ${doc.name}, roll ${total}`);
    }
  }
}
assert.ok(numbers.actors>0,"No actors found");
console.log(JSON.stringify(numbers,null,2));
console.log(prior?"PASS: preexisting stat-block display and loot outcomes unchanged.":"PASS: all stat blocks prepared without mutating source.");
