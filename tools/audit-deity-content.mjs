// Optional integration check for an actual companion content source/stage.
// Usage: node tools/audit-deity-content.mjs CONTENT_ROOT SYSTEM_ID
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {lookupDeity} from "../module/rules/god-resolver.mjs";
const [root,systemId]=process.argv.slice(2);
if(!root||!systemId)throw Error("Specify content directory and expected system namespace.");
const dir=path.join(root,"_source","sw-gods");
const records=fs.readdirSync(dir).filter(f=>f.endsWith(".json")).map(f=>JSON.parse(fs.readFileSync(path.join(dir,f),"utf8"))).filter(d=>Array.isArray(d.pages));
const byClass={}; let canonical=0,excluded=0;
for(const d of records){
 const f=d.flags?.[systemId];
 assert.ok(f?.slug,"Missing deity slug or mismatched namespace: "+d.name);
 const entryStatus=f.data?.canonicalStatus??"(historical)";
 byClass[entryStatus]=(byClass[entryStatus]??0)+1;
 const resolved=lookupDeity(f.slug,{systemId,indexes:[records]});
 if(["canon","canon-supplement","(historical)"].includes(entryStatus)){
   assert.ok(resolved,"Eligible canonical deity failed resolution: "+f.slug);
   assert.equal(resolved.rank,String(f.rank??"").toLowerCase());
   canonical++;
 } else {
   assert.equal(resolved,null,"Reference-only or campaign entry must not infer a rank: "+f.slug);
   excluded++;
 }
}
assert.ok(canonical>0,"No canonical records were checked.");
console.log(JSON.stringify({systemId,canonical,excluded,byClass},null,2));
