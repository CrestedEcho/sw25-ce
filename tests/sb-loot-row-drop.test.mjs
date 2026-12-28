import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import fs from "node:fs";
import {linkedLootUnitPrice,lootDialogPrice,lootFromItem,replaceLootItem,editLootRow,lootRowView} from "../module/rules/sb-modular.mjs";
import {modularDrop,modularAction,addLibraryItem} from "../module/sheets/sb-modular-ui.mjs";
let JSDOM,H;try{const req=createRequire(import.meta.url);({JSDOM}=req("jsdom"));H=req("handlebars");}catch{}
const item={id:"gem",name:"Crystal",type:"item",uuid:"Compendium.world.sw-monster-loot.Item.gem",img:"crystal.webp",system:{price:125,equip:true}};
test("source value distinguishes known zero, missing prepared default and variable source",()=>{
 assert.equal(linkedLootUnitPrice(item),125);
 assert.equal(linkedLootUnitPrice({...item,system:{price:0}}),0);
 assert.equal(linkedLootUnitPrice({...item,system:{price:0},_source:{system:{}}}),null);
 assert.equal(linkedLootUnitPrice({...item,system:{price:0},flags:{"sw25-ce":{data:{price:"Varies"}}}}),null);
 assert.equal(linkedLootUnitPrice({...item,system:{price:50},flags:{"sw25-ce":{data:{sourcePrice:"50–250"}}}}),null);
 assert.equal(linkedLootUnitPrice({...item,system:{price:" "}}),null);
 assert.equal(linkedLootUnitPrice({...item,system:{price:"1,000"}}),1000);
 assert.equal(linkedLootUnitPrice({...item,system:{price:0},_source:{system:{}},flags:{"sw25-ce":{data:{price:"1,000 G"}}}}),1000);
 assert.equal(linkedLootUnitPrice({...item,system:{price:""},flags:{"sw25-ce":{data:{price:"1,000 G"}}}}),null);
 assert.equal(linkedLootUnitPrice({...item,system:{price:""}}),null);
 assert.equal(lootDialogPrice({price:null},item),125);
 let row=editLootRow(lootFromItem(item),{price:""}).row;
 assert.equal(row.price,null);
 assert.equal(lootDialogPrice(row,item),null,"deliberately blank value stays blank");
 row=editLootRow(row,{price:"0"}).row;
 assert.equal(row.price,0);
 assert.equal(lootRowView(row,0).priceLabel,"0 G");
 assert.equal(lootDialogPrice(row,item),0);
});
test("replace source retains threshold and explicit quantity including Nothing",()=>{
 const previous={item:"Nothing",roll:"2-5",min:2,max:5,always:false,quantity:"2d6",price:null,img:"nothing.webp",imgOverride:true,extra:"keep"};
 const draft=replaceLootItem(previous,item);
 assert.deepEqual([draft.roll,draft.min,draft.max,draft.always,draft.quantity,draft.item,draft.price,draft.uuid,draft.imgOverride,draft.extra],["2-5",2,5,false,"2d6","Crystal",125,item.uuid,false,"keep"]);
});
test("actual drop handler replaces existing row, saves explicit optional inventory only once",async()=>{
 const items=[],writes=[],notices=[];
 const rows=[{item:"Nothing",roll:"2-5",min:2,max:5,always:false,quantity:"2d6"},{item:"Feather",roll:"6+"}];
 globalThis.game={user:{isGM:true},packs:new Map()};
 globalThis.ui={notifications:{warn:s=>notices.push(s),info:s=>notices.push(s)}};
 globalThis.fromUuid=async()=>item;
 let choose="on",mode="save";
 globalThis.foundry={applications:{ux:{TextEditor:{implementation:{getDragEventData:()=>({type:"Item",uuid:item.uuid})}}},
 api:{DialogV2:{wait:async options=>{
   assert.match(options.content,/name="price"[^>]*value="125"/);
   assert.match(options.content,/name="alsoInventory"[^>]*>/);
   assert.doesNotMatch(options.content,/name="alsoInventory"[^>]*checked/);
   if(mode==="cancel")return null;
   return {item:item.name,roll:"2-5",quantity:"2d6",price:"125",alsoInventory:choose};
 }}}}};
 const actor={isOwner:true,items,_source:{system:{sb:{loot:rows}}},update:async d=>{writes.push(d);actor._source.system.sb.loot=d["system.sb.loot"]},createEmbeddedDocuments:async(_type,d)=>items.push(...d)};
 const sheet={actor,_sbEdit:true,isEditable:true};
 const row={dataset:{sbLibraryDrop:"loot",sbLootIndex:"0"}};
 const event={target:{closest:()=>row},preventDefault(){},stopPropagation(){}};
 mode="cancel";assert.equal(await modularDrop(sheet,event),true);assert.equal(writes.length,0);assert.equal(items.length,0);
 mode="save";assert.equal(await modularDrop(sheet,event),true);
 assert.equal(writes[0]["system.sb.loot"].length,2);
 assert.equal(writes[0]["system.sb.loot"][0].item,"Crystal");
 assert.equal(writes[0]["system.sb.loot"][0].roll,"2-5");
 assert.equal(writes[0]["system.sb.loot"][0].quantity,"2d6");
 assert.equal(writes[0]["system.sb.loot"][1].item,"Feather");
 assert.equal(items.length,1);assert.equal(items[0].system.equip,false);
 await modularDrop(sheet,event);assert.equal(items.length,1);
 choose=undefined;await addLibraryItem(sheet,"loot",{...item,name:"Other",id:"other",uuid:"Item.other"});
 assert.equal(items.length,1);
 sheet._sbEdit=false;await modularDrop(sheet,event);assert.equal(writes.length,3);
});
test("actual linked edit dialog prefill, blank save, then blank persists",{skip:!JSDOM},async()=>{
 let checked=false;const writes=[],rows=[{...lootFromItem(item),price:null}],copies=[];
 const actor={isOwner:true,items:copies,_source:{system:{sb:{loot:rows}}},update:async d=>{writes.push(d);actor._source.system.sb.loot=d["system.sb.loot"]},createEmbeddedDocuments:async(_t,d)=>copies.push(...d)};
 const sheet={actor,isEditable:true,_sbEdit:true};
 globalThis.game={user:{isGM:true},packs:new Map()};globalThis.fromUuid=async()=>item;
 globalThis.ui={notifications:{warn:s=>assert.fail(s),info:()=>{}}};
 globalThis.foundry={applications:{api:{DialogV2:{wait:async options=>{
   const dom=new JSDOM(`<form>${options.content}</form>`),form=dom.window.document.querySelector("form");
   assert.equal(form.elements.price.value,checked?"":"125");
   assert.equal(form.elements.alsoInventory.checked,false);
   checked=true;form.elements.price.value="";
   return Object.fromEntries(new dom.window.FormData(form).entries());
 }}}}};
 await modularAction(sheet,"sb-lib-loot-edit",{dataset:{index:"0"}});
 assert.equal(writes[0]["system.sb.loot"][0].price,null);
 await modularAction(sheet,"sb-lib-loot-edit",{dataset:{index:"0"}});
 assert.equal(writes[1]["system.sb.loot"][0].price,null);
 assert.equal(copies.length,0);
});
test("rendered sheet table headers and row drop target are clear in Edit only",{skip:!H||!JSDOM},()=>{
 const hb=H.create();
 hb.registerPartial("systems/sw25-ce/templates/actor/sb/sb-num.hbs","<span>0</span>");
 const render=hb.compile(fs.readFileSync(new URL("../templates/actor/sb/sb-loot.hbs",import.meta.url),"utf8"));
 const context={isGM:true,editable:true,canEditLoot:true,loot:[lootRowView({item:"Nothing",roll:"2-5"},0)],stats:{swordShards:{value:0}}};
 const root=new JSDOM(render(context)).window.document;
 assert.deepEqual(Array.from(root.querySelectorAll("[role=columnheader]")).map(x=>x.textContent),["2d6 Roll","Loot","Value","Quantity"]);
 assert.equal(root.querySelector(".sb-loot-roll").tagName,"STRONG");
 assert.equal(root.querySelector("[data-sb-loot-index='0']").dataset.sbLibraryDrop,"loot");
 const play=new JSDOM(render({...context,canEditLoot:false})).window.document;
 assert.equal(play.querySelector("[data-sb-loot-index]"),null);
});
