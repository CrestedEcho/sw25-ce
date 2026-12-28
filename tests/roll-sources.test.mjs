import {test} from "node:test";
import assert from "node:assert/strict";
import {additiveRollSources,explainedRollParts} from "../module/rules/roll-sources.mjs";
import {modParts} from "../module/rules/skill-checks.mjs";
const key="system.effect.allck";
const ef=(name,value,props={},change={type:"add"})=>({name,...props,system:{changes:[{key,value,...change}]}});
test("skill effect attribution preserves actual formula and excludes inactive sources",()=>{
 const actor={effects:[ef("Bless",3),ef("Curse",-2),ef("Ignored",8,{disabled:true}),ef("Suppressed",5,{isSuppressed:true})]};
 const sources=additiveRollSources(actor);
 const parts=modParts({id:"search",label:"Search",pkg:"observation",effects:{allck:1,sources}});
 assert.deepEqual(parts.map(x=>x.value),[3,-2]);
 assert.match(parts[0].label,/Bless/);assert.match(parts[1].label,/Curse/);
 assert.equal(parts.reduce((n,p)=>n+p.value,0),1);
});
test("net-zero named effects remain visible; non-additive or mismatched values stay aggregated",()=>{
 const sources=additiveRollSources({effects:[ef("Bless",2),ef("Curse",2,{}, {type:"subtract"})]});
 assert.equal(explainedRollParts(0,"Checks",sources[key]).length,2);
 assert.deepEqual(explainedRollParts(7,"Checks",sources[key]),[{label:"Checks",value:7,kind:"effect"}]);
 const other=additiveRollSources({effects:[ef("Overwrite",9,{}, {type:"override"})]});
 assert.deepEqual(explainedRollParts(9,"Checks",other[key]),[{label:"Checks",value:9,kind:"effect"}]);
});
