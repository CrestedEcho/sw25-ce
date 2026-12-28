// Static rendering of real HBS partials + rules view model (not a live Foundry test).
// NODE_PATH=/path/to/node_modules node tools/preview/smoke-statblock-layout.mjs /tmp/sb-layout-preview
// Optional SB_PARTIAL_FALLBACK supports testing before a companion branch is merged.
import {pathToFileURL} from "node:url";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {prepareStatBlock} from "../../module/rules/statblock.mjs";
import {buildStatBlockContext} from "../../module/rules/statblock-sheet-data.mjs";
const req=createRequire(import.meta.url), H=req("handlebars"), {JSDOM}=req("jsdom");
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../..");
const out=process.argv[2]??"/tmp/sb-layout-preview";
fs.mkdirSync(out,{recursive:true});
const en=JSON.parse(fs.readFileSync(path.join(root,"lang/en.json"),"utf8"));
const localize=k=>k.split(".").reduce((o,n)=>o?.[n],en)??k;
for(const [key,helper] of Object.entries({
  localize, eq:(a,b)=>a===b, not:a=>!a, and:(...args)=>args.slice(0,-1).every(Boolean),
  or:(...args)=>args.slice(0,-1).some(Boolean), checked:v=>v?"checked":"",
  selectOptions:(o,{hash})=>new H.SafeString(Object.entries(o).map(([key,label])=>`<option value="${key}" ${key===hash.selected?"selected":""}>${label}</option>`).join("")),
  editor:h=>new H.SafeString(`<div class="editor">${h??""}</div>`)
})) H.registerHelper(key,helper);
for(const dir of ["templates/actor/sb","templates/actor/parts"]){
 const dirpaths=[path.join(root,dir)];
 if(process.env.SB_PARTIAL_FALLBACK)dirpaths.unshift(path.join(process.env.SB_PARTIAL_FALLBACK,dir));
 for(const dp of dirpaths)if(fs.existsSync(dp))for(const file of fs.readdirSync(dp).filter(s=>s.endsWith(".hbs"))){
   H.registerPartial("systems/sw25-ce/"+dir+"/"+file,fs.readFileSync(path.join(dp,file),"utf8"));
 }
}
const skillSource=[root,process.env.SB_PARTIAL_FALLBACK].filter(Boolean).map(p=>path.resolve(p,"module/rules/creature-checks.mjs")).find(p=>fs.existsSync(p));
const buildCreatureChecks=skillSource?(await import(pathToFileURL(skillSource))).buildCreatureChecks:()=>({groups:[]});
const compile=H.compile(fs.readFileSync(path.join(root,"templates/actor/actor-statblock-sheet.hbs"),"utf8"));
const css=["sw25.css","sw25-sheet-v2.css","sw25-statblock.css","sw25-techniques.css","sw25-compact.css","sw25-power-chain.css"].map(file=>fs.readFileSync(path.join(root,"css",file),"utf8")).join("\n");
const fixture={level:7,monsterType:"Mythical",source:"Fictional fixture",race:"Fluorite",title:"Archivist and wanderer",settlement:"Harves",faction:"Independent scholar and occasional guide to the royal archives",attitude:"neutral",intelligence:"Human",perception:"Five senses",habitat:["Woodland","Mountain streams"],languages:["Trade Common","Arcana"],description:"<p>Fictional fixture; tests the real shared editor.</p>",notes:"<p>Sample notes</p>",secrets:"<p>SECRET-MARKER</p>",
  fortitude:{value:8},willpower:{value:9},initiative:15,movement:{ground:10,other:30},reputation:8,weakness:12,weakPoint:"WEAK-MARKER",useDeathCheck:true,useFixed:true,
  uniqueSkills:[{name:"Wing Sweep",tags:["major"],description:"<p>Sample original description for a broad sweep.</p>"},{name:"Brace",tags:["minor"],description:"<p>Sample contextual reminder.</p>"}],
  relationships:[{name:"Local clerk",relation:"Friend"}],services:[{name:"Consultation",price:100,notes:"By appointment"}],
  parts:Array.from({length:7},(_,i)=>({name:["Head","Body","Left Wing","Right Wing","Tail","Foreleg","Hindleg"][i],isCore:i===0,count:i===6?2:1,accuracy:{value:6},evasion:{value:5},damage:"2d+6",defense:3,hp:40,hpValue:i===2?-4:32,mp:15,mpValue:9}))
};

 for(const [type,editMode,isGM,width] of [["monster",false,true,940],["monster",true,true,940],["npc",false,false,940],["npc",true,true,700],["monster",false,true,500]]){
  const raw={...fixture,parts:type==="npc"?fixture.parts.slice(0,1):fixture.parts};
  const view=prepareStatBlock(raw,{},type), ctx={...buildStatBlockContext({type,view,raw,isGM,img:""}),actor:{name:type==="npc"?"Archivist Alira":"Sevenfold Wyrm"},
    cssClass:"sw25 sheet actor",editable:true,owner:true,editMode,playMode:!editMode,tokenDisposition:"Neutral",tokenDispositionKey:"neutral",attitudes:{"":"—",neutral:"Neutral"},attitudeLabel:"Neutral",
    descriptionHTML:raw.description,notesHTML:raw.notes,secretsHTML:raw.secrets,creatureSkillChecks:buildCreatureChecks({groups:{creature:4,technique:3,knowledge:5,movement:2},rows:{"adv-climb":{applies:true,mod:1},conceal:{applies:true,mod:0}}},{npc:type==="npc",editable:true}),canEditLibrary:editMode,canEditLoot:editMode&&isGM,showEmbedded:true,
    activeEffects:[{name:"Blessing",img:""}],effectRows:[{name:"Blessing",img:"",id:"a1",source:"Test source",state:"Active",enabled:true,direct:true,duration:"3 rounds",changes:[{label:"Accuracy",value:"+1"}]}],
    loot:[{i:0,img:"",name:"Wyrm Scale",range:"Always",quantityLabel:"×1",priceLabel:"200G"}],
    embeddedActions:[{id:"a2",name:"Fictional talent",kind:"Feat",timing:"Minor",description:"<p>Manual effect.</p>"}],
    items:[{_id:"i1",name:"A very long named consumable for testing narrow sheets",img:"",type:"consumable",consumable:true,left:"3",description:"<p>Item description marker.</p>"}],
    magic:{has:true,multiPart:type==="monster",partChoices:[{i:0,name:"Head",selected:true,isCore:true},{i:1,name:"Body"}],mp:{cur:9,max:15,name:"Head",pct:60},blocks:[{label:"Truespeech Magic",school:"truespeech",level:5,value:5,fixed:12,count:1,shown:[{uuid:"Item.magic",name:"A very long homebrew spell of glimmering fire",level:5,cost:"7 MP",hasPower:true,power:12,description:"<p>Spell description marker.</p>",sub:"Long range · Resist half"}],more:[]}],unassigned:[],schools:[]}
  };
  const assets=path.join(root,"assets");
  const html=compile(ctx).replaceAll("systems/sw25-ce/",`file://${root}/`);
  const label=`${type}-${editMode?"edit":"play"}-${width}`;
  const file=path.join(out,label+".html");
  fs.writeFileSync(file,`<!doctype html><html><head><meta charset="utf-8"><style>${css.replaceAll("../assets/",`file://${assets}/`)}body{margin:0;width:${width}px;height:810px}.window-content {height:794px;box-sizing:border-box}.sb-body .tab{display:none}.sb-body .tab.active{display:block}.fas{font-style:normal}.fa-dice:before{content:"⚄"}.fa-square:before{content:"■"}.fa-pen:before{content:"✎"}.fa-lock:before{content:"🔒"}</style></head><body><div class="sw25-sb"><div class="window-content">${html}</div></div><script>
  for (const tab of document.querySelectorAll('.sb-tabs .item'))tab.addEventListener('click',()=>show(tab.dataset.tab));function show(key){for(const el of document.querySelectorAll('.sb-tabs .item,.sb-body .tab'))el.classList.toggle('active',el.dataset.tab===key)}show("combat")</script></body></html>`);
  const dom=new JSDOM(fs.readFileSync(file,"utf8"),{runScripts:"dangerously"});
  const doc=dom.window.document;
  const count=sel=>doc.querySelectorAll(sel).length;
  assert.equal(count(".sb-vrow"),raw.parts.length);
  assert.equal(count(".sb-vrow [data-sb-path$='.hpValue']"),raw.parts.length);
  assert.equal(count(".sb-shell .sb-body > .tab"),7);
  assert.equal(count("[data-action='sb-attack']"),raw.parts.length);
  assert.equal(count("[name='system.sb.parts.0.hpValue']"),0,"one live HP owner");
  assert.equal(count(".sb-structural"),editMode?1:0);
  assert.equal(count("[data-action='sb-death']"),type==="monster"?1:0);
  assert.equal(count(".sb-secret"),isGM?1:0,"GM secrets view only");
  assert.equal(doc.body.textContent.includes("SECRET-MARKER"),isGM);
  assert.equal(doc.body.textContent.includes("WEAK-MARKER"),isGM);
  for(const key of ["skills","magic","inventory","effects",type==="npc"?"person":"lore","notes"]){
   doc.querySelector(`.sb-tabs [data-tab="${key}"]`).click();
   assert.equal(count(`.sb-body .tab[data-tab="${key}"].active`),1);
  }
  assert.equal(count(".sb-mg-card > .sb-row-description"),1);
  assert.equal(count(".sb-items li.item > .sb-row-description"),1);
  assert.equal(count(".sb-mg-payer select"),type==="monster"?1:0);
  assert.equal(count(".sb-mg-mp"),0,"MP displayed once, in sidebar");
  assert.equal(count(".sb-desc-view"),1,"shared description in the correct Person/Ecology tab");
  assert.equal(count(".sb-loot-library"),isGM?1:0,"loot never shown to non-GM viewers");
  assert.equal(count("[data-action='sb-lib-loot-edit']"),isGM&&editMode?1:0);
  assert.equal(count("[data-kind='loot']"),isGM&&editMode?1:0);
  assert.equal(count("[data-kind='spells']"),editMode?1:0);
  assert.equal(count("[data-kind='abilities']"),editMode?1:0);
  assert.equal(count("[data-action='sb-lib-ability-post']"),1,"ability reference remains available in Play mode");

  dom.window.close();
  console.log("PASS",label);
 }
