// Real browser geometry checks for generated statblock fixtures and actual compact Action rows.
// First run smoke-statblock-layout.mjs with the same outdir.
// NODE_PATH=/path/to/node_modules node tools/preview/verify-qc-layout.mjs /tmp/sb-layout-preview
// Requires Handlebars, Playwright and Chromium executable (CHROMIUM_PATH or @sparticuz/chromium).
import {pathToFileURL} from "node:url";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const req=createRequire(import.meta.url);
const H=req("handlebars"), {chromium}=req("playwright");
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../..");
const out=path.resolve(process.argv[2]??"/tmp/sb-layout-preview"), read=p=>fs.readFileSync(path.join(root,p),"utf8");
const css=["sw25.css","sw25-sheet-v2.css","sw25-statblock.css","sw25-techniques.css","sw25-compact.css","sw25-power-chain.css"].map(file=>read("css/"+file)).join("\n");
const exe=process.env.CHROMIUM_PATH;
const bundled=exe?null:req("@sparticuz/chromium").default;
const browser=await chromium.launch({executablePath:exe??await bundled.executablePath(),args:bundled?.args??["--no-sandbox"],headless:true});
try {
 for(const file of fs.readdirSync(out).filter(f=>/^(monster|npc)-(play|edit)-\d+\.html$/.test(f))){
  const width=Number(file.match(/-(\d+)\.html$/)[1]), page=await browser.newPage({viewport:{width,height:810}});
  await page.goto("file://"+path.join(out,file));
  await page.evaluate(()=>document.documentElement.style.fontSize="20px");
  for(const key of ["combat","skills","magic","inventory","effects",file.startsWith("npc")?"person":"lore","notes"]){
    await page.locator(`.sb-tabs [data-tab="${key}"]`).click();
    const geom=await page.evaluate(key=>{const body=document.querySelector(".sb-body"),tab=body.querySelector(`:scope > [data-tab="${key}"]`),b=body.getBoundingClientRect(),t=tab.getBoundingClientRect();return{gap:t.top-b.top,overflow:body.scrollWidth-body.clientWidth}},key);
    assert.ok(geom.gap>=-1&&geom.gap<24,`${file} ${key} top gap ${geom.gap}`);
    assert.ok(geom.overflow<3,`${file} ${key} horizontal overflow ${geom.overflow}`);
    if(key==="skills"||key==="inventory")await page.screenshot({path:path.join(out,file.replace(".html","-"+key+".png"))});
  }
  await page.locator(".sb-tabs [data-tab=magic]").click();
  const geometry=await page.evaluate(()=>{
    const list=document.querySelector(".sb-magic-list"),card=list.querySelector(".sb-mg-card"),d=card.querySelector("details"),
      row=()=>Array.from(card.children).slice(0,6).map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
    const before=row();d.open=true;const after=row();
    for(let i=0;i<24;i++)list.querySelector(".sb-mg-cards").append(card.cloneNode(true));
    return {before,after,listH:list.clientHeight,listScroll:list.scrollHeight,bodyScroll:document.querySelector(".sb-body").scrollHeight-document.querySelector(".sb-body").clientHeight};
  });
  assert.deepEqual(geometry.before,geometry.after,"spell detail expansion keeps all header cells stable");
  assert.ok(geometry.listH>0&&geometry.listScroll>geometry.listH+100,"long Magic list scrolls independently");
  assert.ok(geometry.bodyScroll<3,"only Magic list should scroll");
  await page.screenshot({path:path.join(out,file.replace(".html","-magic.png"))});
  await page.close();console.log("BROWSER PASS",file);
 }
 const hb=H.create();
 for(const [k,h] of Object.entries({eq:(a,b)=>a===b,sw25WeaponPowerButton:()=>"",sw25SpellPowerButton:()=>""}))hb.registerHelper(k,h);
 const source=read("templates/actor/actor-character-compact.hbs");
 const start=source.indexOf("{{#each compact.groups as |g|}}"),end=source.indexOf("<details class=\"sw-cp-more\" data-sw25-adv=\"compactCombat\"",start);
 const actionRows=hb.compile(source.slice(start,end))({editable:true,sw25Adv:{},compact:{groups:[{title:"Test actions",key:"features",rows:["weapon","spell","technique","consumable","feat"].map((route,i)=>({id:"i"+i,key:"item:i"+i,img:"",name:"Long named "+route+" with extended homebrew name",summary:"A long supplementary line remains visible when expanded",value:"+12 accuracy",timing:"Major Action",button:"Use / Post",hasCast:route==="spell",hasDeclare:route==="feat",consumable:route==="consumable",route,detail:"<p>A long rule description is shown beneath the entire item row. LongUnbrokenFixtureIdentifierForOverflowCheckingABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ</p>"}))}]}});
 for(const width of [940,650,410,300]){
  const body=`<!doctype html><html><head><style>${css.replaceAll("../assets/",`file://${root}/assets/`)}body{margin:0;font-size:20px;height:100vh}.sw-cp-main{overflow:auto!important}.sw-cp-shell{width:${width}px;container-type:inline-size}.sw-cp-main{overflow:visible}.sw25v2.sw25v2-pc{padding:0}.sw-cp-action-list{width:100%;max-width:100%}</style></head><body><form class="sw25 sw25v2-form sw25-compact-form"><section class="sw25v2 sw25v2-pc sw-compact"><div class="eqc-main sw-cp-shell"><div class="sw-cp-main">${actionRows}</div></div></section></form></body></html>`;
  const file=path.join(out,`pc-actions-${width}.html`);fs.writeFileSync(file,body);
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.goto("file://"+file);
  await page.evaluate(()=>document.documentElement.style.fontSize="20px");
  const info=await page.evaluate(()=>{
    const rows=[...document.querySelectorAll(".sw-cp-action")],results=[];
    for(const row of rows){
      const button=row.querySelector(".sw-cp-action-expand"),detail=row.querySelector(".sw-cp-desc");
      const measure=()=>Array.from(row.children).slice(0,5).map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
      const before=measure();
      // The real controller makes exactly these two DOM mutations and records the state.
      button.setAttribute("aria-expanded","true");detail.hidden=false;
      const after=measure(),r=row.getBoundingClientRect(),d=detail.getBoundingClientRect();
      results.push({before,after,row:{left:r.left,right:r.right},detail:{left:d.left,right:d.right},overflow:row.scrollWidth-row.clientWidth});
    }
    return results;
  });
  for (const r of info) {
    assert.deepEqual(r.before,r.after,`PC row geometry stable at ${width}px`);
    assert.ok(r.detail.left>=r.row.left-1&&r.detail.right<=r.row.right+1);
    assert.ok(r.detail.right-r.detail.left>(r.row.right-r.row.left)*.9,"detail spans entire row");
    assert.ok(r.overflow<3,`PC horizontal overflow at ${width}px`);
  }
  await page.screenshot({path:path.join(out,`pc-actions-${width}.png`)});await page.close();
  console.log("BROWSER PASS compact actions",width);
 }
 const skillSource=path.join(root,"module/rules/skill-checks.mjs"),sourceCatalog=path.join(root,"module/data/skill-check-catalog.mjs");
 const {buildSkillChecks,buildAdventurerChecks}=await import(pathToFileURL(skillSource));
 const {SKILL_CHECK_CATALOG}=await import(pathToFileURL(sourceCatalog));
 const en=JSON.parse(read("lang/en.json"));
 const hbSkills=H.create();
 hbSkills.registerHelper("localize",key=>key.split(".").reduce((o,k)=>o?.[k],en)??key);
 hbSkills.registerHelper("concat",(...args)=>args.slice(0,-1).join(""));
 hbSkills.registerHelper("numberFormat",v=>String(v));
 hbSkills.registerPartial("systems/sw25-ce/templates/actor/parts/actor-checks.hbs","");
 const checks=buildSkillChecks({catalog:SKILL_CHECK_CATALOG,classes:[{id:"sc",name:"Scout",level:5,grants:[{id:"conceal",package:"technique"},{id:"hide",package:"movement"}]}],abilities:{dex:{mod:3},agi:{mod:2}},advLevel:5});
 checks.adventurer=buildAdventurerChecks({abilities:{dex:{mod:3},agi:{mod:2}},advLevel:5});
 const skills=hbSkills.compile(read("templates/actor/parts/actor-skillchecks.hbs"))({skillChecks:checks});
 const width=700,skillsPath=path.join(out,"pc-skills-700.html");
 fs.writeFileSync(skillsPath,`<!doctype html><html><head><style>${css.replaceAll("../assets/",`file://${root}/assets/`)}body{margin:0;width:700px;height:100vh}.sw-cp-main{overflow:auto!important}.sw-cp-shell{container-type:inline-size;width:100%}.sw-cp-main{overflow:visible}.sw25v2{padding:0!important}</style></head><body><form class="sw25 sw25v2-form sw25-compact-form"><section class="sw25v2 sw25v2-pc sw-compact"><div class="eqc-main sw-cp-shell"><div class="sw-cp-main"><div class="v2-body">${skills}</div></div></div></section></form></body></html>`);
 const skillPage=await browser.newPage({viewport:{width,height:900}});
 await skillPage.goto("file://"+skillsPath);await skillPage.evaluate(()=>document.documentElement.style.fontSize="20px");
 assert.ok(await skillPage.locator(".skc-row[data-check]").count()>0);
 const total=await skillPage.locator(".skc-thumbnail").count();assert.ok(total>0,"skill icon thumbnails render");
 await skillPage.screenshot({path:path.join(out,"pc-skills-700.png")});
 await skillPage.close();
 console.log("BROWSER PASS PC skill icons",total);
}finally{await browser.close();}
