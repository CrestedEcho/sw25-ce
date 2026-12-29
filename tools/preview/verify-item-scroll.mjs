// Real Chromium geometry checks of actual class and other item HBS templates,
// using a Foundry-like V1 window shell and an editor helper fixture.
// Usage: NODE_PATH=/path/to/node_modules CHROMIUM_PATH=/path/to/chromium node tools/preview/verify-item-scroll.mjs OUTDIR
// Dependencies: Handlebars, Playwright and Chromium (@sparticuz/chromium optional).
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const req=createRequire(import.meta.url), H=req("handlebars"), {chromium}=req("playwright");
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../.."),out=path.resolve(process.argv[2]??"/tmp/sw25-item-scroll");
fs.mkdirSync(out,{recursive:true});
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const lang=JSON.parse(read("lang/en.json")), hb=H.create(), dataTemplate=JSON.parse(read("template.json"));
const localize=k=>k?.split(".").reduce((x,n)=>x?.[n],lang)??k??"";
for(const [k,fn] of Object.entries({
 select:(v,o)=>o.fn(this),localize,eq:(a,b)=>a===b,ne:(a,b)=>a!==b,gt:(a,b)=>a>b,gte:(a,b)=>a>=b,lt:(a,b)=>a<b,lte:(a,b)=>a<=b,
 and:(...a)=>a.slice(0,-1).every(Boolean),or:(...a)=>a.slice(0,-1).some(Boolean),not:a=>!a,
 checked:v=>v?"checked":"",numberFormat:v=>(Number(v)>=0?"+":"")+Number(v||0),growth:()=>"◆",
 selectOptions:(obj,{hash})=>new H.SafeString(Object.entries(obj??{}).map(([key,label])=>`<option value="${key}" ${key===hash.selected?"selected":""}>${label}</option>`).join("")),
 editor:h=>new H.SafeString(`<div class="editor"><div class="editor-content">${h??""}</div></div>`),
 localizeFairyProp:localize,localizeProp:localize,localizeResist:localize,localizeResistType:localize,localizeResourceType:localize,localizeStatus:localize,
 sw25WeaponPowerButton:()=>"",sw25SpellPowerButton:()=>""
}))hb.registerHelper(k,fn);
for(const folder of ["templates/item/parts","templates/helper"])for(const name of fs.readdirSync(path.join(root,folder)).filter(n=>n.endsWith(".hbs")))hb.registerPartial("systems/sw25-ce/"+folder+"/"+name,read(folder+"/"+name));
const css=["sw25.css","sw25-sheet-v2.css","sw25-statblock.css","sw25-techniques.css","sw25-compact.css","sw25-power-chain.css"].map(n=>read("css/"+n)).join("\n").replaceAll("../assets/",`file://${root}/assets/`);
const fontAwesome=process.env.FONTAWESOME_CSS?'<link rel="stylesheet" href="file://'+process.env.FONTAWESOME_CSS+'">':"";
const fixtureText=Array.from({length:16},(_,i)=>`<p><b>Example rules paragraph ${i+1}.</b> This fixture exercises the full-height Description editor, resizable item window, and long rules prose. ALongUnbrokenFixtureIdentifierABCDEFGHIJKLM wraps safely.</p>`).join("")+"<p id='last-description'>END OF DESCRIPTION</p>";
const systemFor=type=>{
 const base=dataTemplate.Item[type],system=Object.assign({},...((base?.templates??[]).map(k=>structuredClone(dataTemplate.Item.templates[k]??{}))),structuredClone(base??{}));
 return {...system,description:fixtureText,appearance:fixtureText,overview:"A clear summary with a very long homebrew title",isEdit:false,skilllevel:10,skillexp:27500,skillbase:{dex:12,agi:13,str:10,vit:14,int:16,mnd:14},type:"sorcerer",target:"One target",range:"30 m",time:"10 seconds",mpcost:3,level:5,categoryname:"Sword",rank:"A",price:650,quantity:1};
};
const exe=process.env.CHROMIUM_PATH,bundled=exe?null:req("@sparticuz/chromium").default;
const browser=await chromium.launch({executablePath:exe??await bundled.executablePath(),args:bundled?.args??["--no-sandbox"],headless:true});
try {
 const kinds=process.env.PREVIEW_KINDS?.split(",")??["skill","session","background","spell","race","weapon","armor","accessory","combatability","consumable","item","enhancearts","magicalsong","alchemytech","ridingtrick","phasearea","tactics","infusion","barbarousskill","essenceweave","check","resource","raceability","language","monsterability","action","otherfeature"];
 for(const type of kinds){
   const system=systemFor(type),ctx={cssClass:"editable sw25v2-lite",item:{_id:"fixture",name:type==="skill"?"Daemonologist":`A long ${type} name for layout quality checks`,img:`file://${root}/assets/icons/skill.svg`,system},system:{...system,raceName:"Lildraken",source:"Core Rulebook",roll:"4–5",status:"standard"},bg:{base:{skill:6,body:10,mind:8},unspentXp:1000},classChoices:["Fighter Lv. 1","Scout Lv. 1 + Ranger Lv. 1"],config:{},editable:true,owner:true,spellActivation:{label:"Major action"},racePortraits:[],raceDice:[],effects:[]};
   const actual=hb.compile(read(`templates/item/item-${type}-sheet.hbs`))(ctx);
   const variants=type==="skill"||type==="spell"||type==="weapon"||type==="race"||type==="background"?[[760,540,16,false],[370,540,20,false],[760,540,20,true]]:[[620,480,20,false]];
   for(const [width,height,font,dark] of variants){
     const page=await browser.newPage({viewport:{width,height}});
     const file=path.join(out,`item-${type}-${width}-${font}${dark?"-dark":""}.html`);
     fs.writeFileSync(file,`<!doctype html><html><head>${fontAwesome}<style>${css}html{font-size:${font}px}*{box-sizing:border-box}body{margin:0}.window-app{display:flex;flex-direction:column;width:100%;height:100vh}.window-header{height:30px;flex:none;background:#564b42;color:white;padding:3px 8px}.window-content{flex:1;min-height:0}.sheet-tabs{display:flex}.flexrow{display:flex;align-items:center}.flexrow>*{flex:1;min-width:0}.flexcol{display:flex;flex-direction:column}.sheet-body>.tab:not(.active){display:none}.editor-content p{margin:0 0 .75em}.window-content>form .sheet-header .header-fields{flex:1;min-width:0}.profile-img{object-fit:contain}input,select{font:inherit}h1{margin:0}.sheet-header h1 input{font:inherit}</style></head><body><div class="window-app sw25 sw25v2-window sw25-item-scroll sheet item ${dark?"theme-dark":""}"><header class="window-header">Sheet · ${type}</header><div class="window-content">${actual.replace('class="editable sw25v2-lite"','class="editable sw25v2-lite'+(dark?' theme-dark':'')+'"').replaceAll("/systems/sw25-ce/",`file://${root}/`).replaceAll("systems/sw25-ce/",`file://${root}/`)}</div></div><script>for(const n of document.querySelectorAll(".sheet-tabs [data-tab]"))n.addEventListener("click",()=>{for(const el of document.querySelectorAll(".sheet-tabs [data-tab],.sheet-body>.tab"))el.classList.toggle("active",el.dataset.tab===n.dataset.tab)});document.querySelector('.sheet-tabs [data-tab="description"]')?.click();</script></body></html>`);
     await page.goto("file://"+file);
     const result=await page.evaluate(()=>{
       const form=document.querySelector(".window-content>form"),head=form.querySelector(":scope>.sheet-header,.sw25item>.header"),nav=form.querySelector(".sheet-tabs"),body=form.querySelector(".sheet-body");
       const geom=()=>({headTop:head.getBoundingClientRect().top,headBottom:head.getBoundingClientRect().bottom,navTop:nav?.getBoundingClientRect().top??head.getBoundingClientRect().bottom,navBottom:nav?.getBoundingClientRect().bottom??head.getBoundingClientRect().bottom,bodyTop:body.getBoundingClientRect().top,bodyBottom:body.getBoundingClientRect().bottom,bodyH:body.clientHeight,scrollH:body.scrollHeight,formScrollH:form.scrollHeight,formH:form.clientHeight,bodyX:body.scrollWidth-body.clientWidth});
       const before=geom();body.scrollTop=body.scrollHeight;const after=geom(),target=Array.from(body.querySelectorAll("#last-description")).at(-1),r=target?.getBoundingClientRect();
       return {before,after,scrollTop:body.scrollTop,formScroll:form.scrollTop,lastVisible:r? r.top<=after.bodyBottom&&r.bottom>=after.bodyTop:null};
     });
     assert.ok(result.before.headBottom<=result.before.navTop+1,`${type}: header/nav overlap`);
     assert.ok(result.before.navBottom<=result.before.bodyTop+1,`${type}: nav/body overlap`);
     assert.ok(result.before.bodyH>40,`${type}: insufficient body area ${JSON.stringify(result)}`);
     assert.equal(result.before.headTop,result.after.headTop,`${type}: header must remain fixed during body scroll`);
     assert.equal(result.before.navTop,result.after.navTop,`${type}: navigation must remain fixed during body scroll`);
     assert.equal(result.formScroll,0,`${type}: form must not scroll`);
     if(result.lastVisible!==null){assert.ok(result.scrollTop>0,`${type}: long description must scroll`);assert.equal(result.lastVisible,true,`${type}: last paragraph reachable`);}
     if(type==="skill"||type==="spell"||type==="weapon"||type==="race"||type==="background")await page.screenshot({path:file.replace(".html",".png")});
     for(const tab of ["details","effects","customs"]){
       const button=page.locator(`.sheet-tabs [data-tab="${tab}"]`);
       if(await button.count()===1){await button.click();assert.equal(await page.locator(`.sheet-body>.tab[data-tab="${tab}"].active`).count(),1);}
     }
     await page.close();console.log("ITEM SCROLL PASS",type,width,font,dark?"dark":"light");
   }
 }
 // The exact production ability grid from the compact and classic character templates.
 const abilities=Object.fromEntries(["dex","agi","str","vit","int","mnd"].map((k,i)=>[k,{value:[20,22,24,25,37,20][i],mod:[3,3,4,4,6,3][i],dice:"2d",racevalue:12,basename:"A",valuebase:5,valuegrowth:4,valuemodify:0}]));
 for(const kind of ["actor-character-compact.hbs","actor-character-sheet.hbs"]){
  const source=read("templates/actor/"+kind),start=source.indexOf('<div class="abil">'),end=source.indexOf('<div class="base">',start);
  const actual=hb.compile(source.slice(start,end))({system:{abilities}});
  for(const [width,font,dark] of [[940,16,false],[620,20,true],[320,20,false]]){
   const file=path.join(out,`ability-${kind.includes("compact")?"compact":"classic"}-${width}-${font}${dark?"-dark":""}.html`);
   fs.writeFileSync(file,`<!doctype html><html><head>${fontAwesome}<style>${css}html{font-size:${font}px}body{margin:0;width:${width}px;height:100vh}.sw-cp-shell{display:block!important;width:100%;container-type:inline-size}.sw-cp-main{display:block!important;width:100%;overflow:auto!important}.v2-body{display:block!important;width:100%;container-type:inline-size;overflow:visible!important;height:auto!important}</style></head><body><form class="sw25 sw25v2-form sw25-compact-form"><section class="sw25v2 sw25v2-pc ${kind.includes("compact")?"sw-compact":""} ${dark?"theme-dark":""}"><div class="sw-cp-shell"><div class="sw-cp-main"><div class="v2-body">${actual.replaceAll("/systems/sw25-ce/",`file://${root}/`)}</div></div></div></section></form></body></html>`);
   const page=await browser.newPage({viewport:{width,height:600}});await page.goto("file://"+file);
   const colors=await page.evaluate(()=>{
     const cells=Array.from(document.querySelectorAll(".abil .ab .b")),normalBefore=[getComputedStyle(cells[0]).backgroundColor,getComputedStyle(cells[0]).color];
     for(const [i,sign] of [[4,"plus"],[5,"minus"]]){cells[i].classList.add("sw-stat-adjusted","sw-stat-"+sign);const s=document.createElement("small");s.className="sw-stat-change";s.textContent=sign==="plus"?"(+1)":"(-1)";cells[i].append(s);}
     return {normalBefore,normalAfter:[getComputedStyle(cells[0]).backgroundColor,getComputedStyle(cells[0]).color],adjusted:[4,5].map(i=>({bg:getComputedStyle(cells[i]).backgroundColor,color:getComputedStyle(cells[i]).color,child:getComputedStyle(cells[i].querySelector("small")).color,width:cells[i].getBoundingClientRect().width,card:cells[i].closest(".ab").getBoundingClientRect().width}))};
   });
   assert.deepEqual(colors.normalBefore,colors.normalAfter,"unmodified badge unchanged");
   assert.deepEqual(colors.adjusted.map(x=>[x.bg,x.color,x.child]),[["rgb(220, 239, 220)","rgb(23, 74, 42)","rgb(23, 74, 42)"],["rgb(249, 221, 221)","rgb(119, 30, 37)","rgb(119, 30, 37)"]]);
   assert.ok(colors.adjusted.every(x=>x.width<=x.card+1),"badge fits ability tile "+JSON.stringify(colors));
   await page.screenshot({path:file.replace(".html",".png")});await page.close();console.log("ABILITY BADGE PASS",kind,width,font,dark?"dark":"light");
  }
 }
}finally{await browser.close();}
