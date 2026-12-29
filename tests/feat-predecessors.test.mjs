import test from "node:test";
import assert from "node:assert/strict";
import {REPLACEMENTS} from "../module/rules/feat-progression.mjs";
import {featReferencePacks,featPredecessors,predecessorSlugs,previousFeatHTML} from "../module/rules/feat-predecessors.mjs";
import {featCardHtml} from "../module/ce7/feat-logic.mjs";
import {featLedger} from "../module/sheets/feat-ledger.mjs";
const id="sw25-ce";
const item=(slug,name=slug,description="Existing reference description")=>({type:"combatability",name,flags:{[id]:{slug,source:"CR I p. 255"}},system:{description},id:slug,_id:slug,testUserPermission:()=>true});
const makePack=(docs,visible=true)=>({documentName:"Item",visible,getIndex:async()=>docs,getDocument:async key=>docs.find(d=>d._id===key)});
test("all identified replacement ranks resolve to their actual predecessor; III also includes I",()=>{
 for(const [before,r] of Object.entries(REPLACEMENTS))assert.equal(predecessorSlugs(item(r.next))[0],before);
 assert.deepEqual(predecessorSlugs(item("power-strike-iii")),["power-strike-ii","power-strike-i"]);
 assert.deepEqual(predecessorSlugs(item("infight-i")),[]);
 assert.deepEqual(predecessorSlugs({...item("infight-ii"),type:"spell"}),[]);
 assert.deepEqual(predecessorSlugs({...item("infight-ii"),flags:{[id]:{slug:"infight-ii",homebrew:true}}}),[]);
});
test("only active-channel compendiums, prior rank need not be on actor, chat contains snapshot and original",async()=>{
 const [primary,fallback]=featReferencePacks(id), prior=item("infight-i","Infight I","<p>Lock onto one target.</p><p>Cannot attack another character.</p>"),upgraded=item("infight-ii","Infight II","<p>+4 damage on a hit.</p>");
 const packs=new Map([[primary,makePack([prior])],[fallback,makePack([item("infight-i","Wrong older entry")])]]);
 const rows=await featPredecessors(upgraded,{packs,systemId:id,user:{isGM:false}});
 assert.deepEqual(rows,[{name:"Infight I",description:"Lock onto one target. Cannot attack another character.",source:"CR I p. 255"}]);
 const card=featCardHtml(upgraded,"Requirements",rows);
 assert.match(card,/\+4 damage/);assert.match(card,/Previous version: Infight I/);assert.match(card,/Cannot attack another character/);
 assert.match(card,/<details class="sw25-prev-feat">/);
 assert.equal(upgraded.system.description,"<p>+4 damage on a hit.</p>");
});
test("missing or private sources do not expose text; HTML is escaped",async()=>{
 const [primary,fallback]=featReferencePacks(id), prior=item("infight-i"),upgraded=item("infight-ii"),user={isGM:false};
 prior.testUserPermission=()=>false;
 const packs=new Map([[primary,makePack([prior])],[fallback,makePack([item("infight-i")],false)]]);
 const rows=await featPredecessors(upgraded,{packs,systemId:id,user});
 assert.equal(rows[0].missing,true);
 assert.doesNotMatch(previousFeatHTML(rows),/Existing reference description/);
 assert.doesNotMatch(previousFeatHTML([{name:"<img>",description:"<script>bad</script>"}]),/<script>|<img>/);
});
test("expanded feat ledger includes display-only prior rows",()=>{
 const upgraded=item("infight-ii","Infight II");upgraded.system={...upgraded.system,featSource:"slot",featLevel:1};
 const rows=[{name:"Infight I",description:"Lock onto one target."}];
 const ledger=featLedger([upgraded],{advLevel:10,previousFeats:{[upgraded.id]:rows}});
 assert.deepEqual(ledger.slots[0].previous,rows);
 assert.equal(ledger.slots[1].previous,undefined);
});
