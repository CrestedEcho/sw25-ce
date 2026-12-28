/** Compare bundled data with the privately supplied Core III page-marked text extraction.
 * No source files or extracted rows are copied into the repository. Prints only audit counts
 * and cell-level discrepancy coordinates. Usage: node tools/audit-power-table.mjs <text-file>
 */
import { readFileSync } from "node:fs";
import { POWER_TABLE } from "../module/data/power-table.mjs";
const file=process.argv[2];if(!file){console.error("Pass the path to your own Core Rulebook III page-marked text extraction.");process.exit(2);}
const src=readFileSync(file,"utf8");
let page=0;const rows=new Map(),duplicates=[],mismatches=[];
for(const line of src.split(/\r?\n/)){
 const mark=line.match(/^=== PAGE (\d+) ===\s*$/);if(mark)page=Number(mark[1]);
 if(page<462||page>465)continue;
 const m=line.match(/^\s*(\d+)\s+\*\s+((?:\d+\s+){9}\d+)\s*$/);if(!m)continue;
 const k=Number(m[1]),cells=m[2].split(/\s+/).map(Number);if(k<0||k>100)continue;
 if(rows.has(k))duplicates.push(k);rows.set(k,page);
 cells.forEach((v,i)=>{if(v!==POWER_TABLE[k]?.[i])mismatches.push({page,power:k,total:i+3});});
}
const missing=Array.from({length:101},(_,k)=>k).filter(k=>!rows.has(k));
console.log(JSON.stringify({ratings:rows.size,cells:10*rows.size,duplicates,missing,mismatches},null,2));
if(missing.length||duplicates.length||mismatches.length)process.exitCode=1;
