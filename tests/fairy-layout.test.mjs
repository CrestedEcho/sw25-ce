import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {decorateCompactRows} from "../module/sheets/compact-row-controls.mjs";
import {fairyContractModel, fairyEligibility} from "../module/rules/fairy-contract.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const partial=read("templates/actor/parts/actor-spells-fairy.hbs");
const summary=read("templates/actor/parts/actor-fairy-contract.hbs");
const css=read("css/sw25-compact.css");
test("fairy summary uses a flexible text track and explicitly bounded renewal control",()=>{
  assert.match(summary,/class="sw-fairy-summary-text"/);
  assert.match(css,/\.sw-fairy-summary\{[^}]*grid-template-columns:minmax\(0,1fr\) auto/);
  assert.match(css,/\.sw-fairy-summary > \.sw-fairy-renew\{[^}]*width:auto!important/);
  assert.match(css,/@container \(max-width:535px\)[^\n]*\.sw-fairy-summary\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(partial,/GM override/);assert.match(partial,/disabled aria-disabled="true"/);assert.doesNotMatch(partial,/>Review<\//);
});
function fakeRow(id, native){
  const buttons=[];
  const end={append:b=>buttons.push(b),prepend:b=>buttons.unshift(b)};
  if(native)buttons.push({className:"sw25-spell-name",textContent:"Post"});
  return {dataset:{itemId:id},buttons,end,closest:()=>null,
    querySelector(sel){
      if(sel===".sw-cp-pin")return buttons.find(b=>b.className.includes("sw-cp-pin"));
      if(sel.includes(".sw-fairy-spell-actions > button.sw25-spell-name"))return buttons.find(b=>b.className==="sw-cp-spell-post"||native&&b.className==="sw25-spell-name");
      if(sel.startsWith(".sw-fairy-spell-actions"))return end;
      return null;
    },append(){throw Error("controls must not fall outside action column");}};
}
test("compact decoration preserves one native Fairy Post, pins inside the action cell, and leaves standard spells functional",()=>{
  const fairy=fakeRow("fairy",true),other=fakeRow("other",false);
  const root={ownerDocument:{createElement:()=>({dataset:{},setAttribute(){}})},querySelectorAll:s=>s.includes("li.item")?[fairy,other]:[]};
  const sheet={_compactModel:{pins:["item:fairy"],rows:[{key:"item:fairy"},{key:"item:other"}]},actor:{items:new Map([["fairy",{type:"spell"}],["other",{type:"spell"}]])}};
  decorateCompactRows(sheet,root);decorateCompactRows(sheet,root);
  assert.deepEqual(fairy.buttons.map(x=>x.textContent),["Post","★"]);
  assert.deepEqual(other.buttons.map(x=>x.textContent),["Post","☆"]);
});
let H,JSDOM;try{const req=createRequire(import.meta.url);H=req("handlebars");({JSDOM}=req("jsdom"));}catch{}
test("rendered Fairy rows show clear role-specific controls, remain idempotent, and preserve edit controls", {skip:!H||!JSDOM},()=>{
  const hb=H.create();hb.registerHelper("sw25SpellPowerButton",()=> "");
  const keys=["earth","water","fire","wind","light","dark"],i={_id:"s",type:"spell",name:"Healing Water",system:{type:"fairy",fairytype:"propfairy",fairyprop:"fairylight",level:1}};
  const a={type:"character",isOwner:true,system:{attributes:{fairy:Object.fromEntries(keys.map((k,j)=>[k,j!==3]))}},items:[{name:"Fairy Tamer",type:"skill",system:{skilllevel:5}}]};
  const invalid=fairyEligibility(a,i);assert.equal(invalid.ok,false);
  const ready={...invalid,ok:true,status:"Ready"};
  for(const [gate,gm,expected,disabled] of [[invalid,false,"Unavailable",true],[invalid,true,"GM override",false],[ready,false,"Cast",false]]){
    for(const edit of [false,true]){
      const c={system:{isEdit:edit},isOwner:true,fairyRows:[{item:i,row:{mp:"3 MP",timing:"Major"},gate,canOverride:gm}]};
      const dom=new JSDOM('<main class="sw-cp-main">'+hb.compile(partial)(c)+'</main>');
      const root=dom.window.document;const sheet={actor:{items:new Map([["s",i]])},_compactModel:{pins:["item:s"],rows:[{key:"item:s"}]}};
      decorateCompactRows(sheet,root);decorateCompactRows(sheet,root);
      const row=root.querySelector("li.item"),actions=row.querySelector(".sw-fairy-spell-actions"),btn=actions.querySelector(".sw-fairy-cast");
      assert.equal(actions.querySelectorAll("button.sw25-spell-name").length,1);
      assert.equal(row.querySelectorAll(".sw-cp-spell-post").length,0);
      assert.equal(actions.querySelectorAll(".sw-cp-pin").length,1);
      assert.equal(row.querySelectorAll(".sw-cp-pin").length,1);
      assert.equal(btn.textContent,expected);assert.equal(btn.disabled,disabled);assert.equal(btn.classList.contains("sw25-spell-cast"),!disabled);
      assert.equal(actions.querySelectorAll(".item-edit,.item-delete").length,edit?2:0);
      dom.window.close();
    }
  }
  assert.match(hb.compile(summary)({contract:fairyContractModel(a)}),/Invalid or no active contract/);
});

test("all nine technique types retain one Use/Post/expand and favorite in Actions in either render order", {skip:!JSDOM},async()=>{
  const {hookSheet}=await import("../module/rules/technique-ui.mjs");
  const {TECHNIQUE_CLASSES}=await import("../module/rules/techniques.mjs");
  const types=Object.keys(TECHNIQUE_CLASSES);
  const items=types.map((type,i)=>({id:"t"+i,type,name:TECHNIQUE_CLASSES[type].title,system:{mpcost:3,type:"song",upget:1,resistname:"Optional"}}));
  class Collection extends Map{[Symbol.iterator](){return this.values();}}
  const oldDoc=globalThis.document,oldGame=globalThis.game;
  try {
    globalThis.game={user:{isGM:true}};
    for(const decorateFirst of [true,false])for(const edit of [true,false]){
      // Old native technique list shape; one row deliberately lacks a legacy item-controls cell.
      const markup=items.map((item,i)=>`<ol class="items-list"><li class="items-header"><a class="item-create" data-type="${item.type}">New</a></li>
        <li class="item" data-item-id="${item.id}"><div class="flexrow"><div class="item-name"><div class="item-image"><a class="rollable"><img /></a></div><h4 class="item-label">${item.name}</h4></div>
        <div class="item-prop">Old value</div>${i===0?"":'<div class="item-controls"><a class="item-edit">Edit</a><a class="item-delete">Delete</a></div>'}</div><div class="item-description" style="display:none">Details</div></li></ol>`).join("");
      const dom=new JSDOM('<main class="sw-cp-main"><div class="sw-companion-host"></div><div class="sw-compact-techniques">'+markup+'</div></main>');
      globalThis.document=dom.window.document;const root=document.querySelector("main");
      const a={type:"character",isOwner:true,system:{isEdit:edit,mp:{value:30,max:30},hp:{value:35,max:35}},items:new Collection(items.map(i=>[i.id,i]))};
      const sheet={actor:a,isEditable:true,_compactModel:{pins:["item:t0"],rows:items.map(i=>({key:"item:"+i.id}))}};
      if(decorateFirst)decorateCompactRows(sheet,root);
      hookSheet(sheet,root);hookSheet(sheet,root);decorateCompactRows(sheet,root);hookSheet(sheet,root);
      assert.equal(root.querySelectorAll(".sw-tech-banner").length,9);
      assert.equal(root.querySelectorAll(".sw-tech-table-row").length,9);
      for(const row of root.querySelectorAll(".sw-tech-table-row")){
        const actions=row.querySelector(".sw-tech-inline-actions");
        for(const selector of [".sw-tech-post",".sw-tech-reference",".sw-tech-expand",".sw-cp-pin"]){
          assert.equal(row.querySelectorAll(selector).length,1,selector+" once "+row.dataset.itemId);
          assert.equal(actions.querySelectorAll(selector).length,1,selector+" in Actions");
        }
        assert.equal(row.querySelectorAll(".sw-cp-tech-info").length,0);
        assert.equal(row.querySelector(".sw-tech-post").textContent,"Use");
        assert.equal(row.querySelector(".sw-tech-reference").textContent,"Post");
      }
      dom.window.close();
    }
  }finally{globalThis.document=oldDoc;globalThis.game=oldGame;}
});
