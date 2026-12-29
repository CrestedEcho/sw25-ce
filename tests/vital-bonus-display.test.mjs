import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {decorateStatIndicators} from "../module/sheets/stat-badges.mjs";
const require=createRequire(import.meta.url);
let JSDOM,H;
try {JSDOM=require("jsdom").JSDOM;H=require("handlebars").create();}catch{}
const source=name=>readFileSync(new URL("../templates/actor/"+name,import.meta.url),"utf8");

test("both native vital layouts separate labels and values for responsive badges",()=>{
 for(const name of ["actor-character-compact.hbs","actor-character-sheet.hbs"]){
  const s=source(name);
  assert.equal((s.match(/class="sw-vital-content"/g)||[]).length,2);
  assert.equal((s.match(/class="sw-vital-label"/g)||[]).length,2);
  assert.equal((s.match(/class="sw-vital-value"/g)||[]).length,2);
 }
});

test("rendered HP and MP badges are signed, accessible, retain authoritative totals and never duplicate", {skip:!H||!JSDOM},()=>{
 H.registerHelper("localize",x=>x.split(".").at(-1));
 H.registerHelper("sw25pct",(v,m)=>m?100*v/m:0);
 for(const name of ["actor-character-compact.hbs","actor-character-sheet.hbs"]){
  const s=source(name);
  const begin=s.indexOf('<div class="bars">'),end=s.indexOf('{{#if system.toFellow}}',begin);
  const render=H.compile(s.slice(begin,end)+'</div>');
  for(const isEdit of [false,true]) for(const mod of [10,-10,0]){
   const system={isEdit,hp:{value:37,max:47,hpmod:mod},mp:{value:93,max:93,mpmod:mod},attributes:{}};
   const dom=new JSDOM(render({system})),doc=dom.window.document;
   const saved=globalThis.document;globalThis.document=doc;
   try{
    const actor={type:"character",system,items:new Map(),effects:[]};
    const sheet={actor,compactLayout:name.includes("compact")};
    const before=JSON.stringify(system);
    decorateStatIndicators(sheet,doc.body);
    decorateStatIndicators(sheet,doc.body);
    for(const key of ["hp","mp"]){
     const bar=doc.querySelector(".bar."+key), badge=bar.querySelector(".sw-vital-bonus");
     assert.equal(bar.querySelectorAll(".sw-vital-bonus").length,mod?1:0);
     assert.equal(bar.querySelector(".sw-vital-value input").name,`system.${key}.${isEdit?key+"mod":"value"}`);
     assert.equal(bar.querySelector(".sw-vital-value input").value,String(isEdit?mod:system[key].value));
     if(mod){
      assert.equal(badge.textContent,mod>0?"+10":"−10");
      assert.equal(badge.getAttribute("aria-label"),`Maximum ${key.toUpperCase()} modifier ${badge.textContent}`);
      assert.ok(badge.parentElement.classList.contains(mod>0?"sw-stat-plus":"sw-stat-minus"));
      assert.match(bar.title,/Base:/);
      assert.match(bar.title,/Current:/);
     }
    }
    assert.equal(JSON.stringify(system),before);
   }finally{globalThis.document=saved;dom.window.close();}
  }
 }
});
