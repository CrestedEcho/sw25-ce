import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {normalizeCompanionLinks,companionGroups,companionLinks,resolveCompanion,companionCandidates,companionPreview,COMPANION_FLAG} from "../module/rules/companion-links.mjs";
import {handleCompanionDrop,unlinkCompanion,summonCompanion,requestCompanionPlacement,validateCompanionRequest,fulfillCompanionRequest,renderCompanionSection,renderCompanionRequest,openCompanion,linkCompanion,publicLoreText} from "../module/sheets/companion-ui.mjs";
const SYS="sw25-ce",group="daemonologist",uuid="Actor.imp";
const player={id:"player",isGM:false,can:()=>true},gm={id:"gm",isGM:true,can:()=>true};
function fixture(){
  const ranks={character:3,imp:3};
  const char={id:"character",uuid:"Actor.character",documentName:"Actor",type:"character",name:"Mage",system:{isEdit:true},items:[{type:"skill",name:"Daemonologist",system:{skilllevel:1}}],flags:{[SYS]:{}},testUserPermission(u,p){return u?.isGM||ranks.character>=(p==="OWNER"?3:2);},async setFlag(s,k,v){this.flags[s][k]=v;}};
  const imp={id:"imp",uuid,documentName:"Actor",type:"monster",name:"Imp",img:"imp.webp",system:{sb:{level:3,description:"Visible",notes:"Secret",parts:[{name:"Body",hp:12,mp:7}]}},testUserPermission(u,p){return u?.isGM||ranks.imp>=(p==="OWNER"?3:2);}};
  const sheet={actor:char,isEditable:true,render(){}},scene={id:"scene",name:"Map",async createEmbeddedDocuments(t,docs){created.push(...docs);assert.equal(t,"Token");return docs;}};
  const users=new Map([[gm.id,gm],[player.id,player]]);users.activeGM=gm;const created=[],posted=[];
  const canvas={ready:true,scene,level:{id:"floor"},tokens:{}};
  const env={game:{user:player,users,actors:new Map([[imp.id,imp],[char.id,char]]),scenes:new Map([[scene.id,scene]])},canvas,config:{Token:{documentClass:{canUserCreate:()=>true}}},notify:{},Chat:{async create(data){const m={...data,id:"message",author:env.game.user,async setFlag(s,k,v){this.flags[s][k]=v;},getFlag(s,k){return this.flags[s][k];}};posted.push(m);return m;}}};
  const proto={_id:"prototype",actorId:"imp",actorLink:false,texture:{src:"imp.webp"},flags:{tokenflip:{faces:[{id:"same"}]}}};
  const token=(d)=>({parent:scene,canUserModify:()=>true,toObject:()=>structuredClone(d)});
  imp.getTokenDocument=async (data,opts)=>{assert.equal(opts.parent,scene);return token({...proto,...data});};
  canvas.tokens.placeTokens=async(d,opts)=>{assert.equal(opts.create,false);const confirmed=token({...d[0],x:321,y:456});return opts.preConfirm({document:confirmed})?[confirmed]:[];};
  const link=()=>char.setFlag(SYS,COMPANION_FLAG,[{group,uuid}]);
  return {ranks,char,imp,sheet,scene,canvas,env,created,posted,proto,token,link};
}
test("groups and references retain only canonical world Actor UUIDs",()=>{
  const links=normalizeCompanionLinks([{group,uuid,secret:"no"},{group,uuid},{group:"other",uuid:"Scene.abc.Token.def"},{group:"bad",uuid}]);
  assert.deepEqual(links,[{group,uuid}]);
  assert.equal(companionGroups([],links)[0].learned,false);
  assert.deepEqual(companionGroups([{type:"skill",name:"Rider",system:{skilllevel:2}}],[],{editing:true}).map(g=>g.id),["rider","other"]);
});
test("drop only links actor from directory in Edit mode with view and ownership",async()=>{
  const f=fixture(),event={target:{closest:()=>({dataset:{swCompanionDrop:group}})}};
  f.char.system.isEdit=false;assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).ok,false);
  f.char.system.isEdit=true;assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Item",uuid},f.env)).ok,false);
  f.ranks.imp=1;assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).ok,false);
  f.ranks.imp=2;assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).ok,false);
  f.ranks.imp=3;
  assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).changed,true);
  assert.deepEqual(companionLinks(f.char),[{group,uuid}]);assert.equal(f.imp.flags,undefined);
  assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).changed,false);
  assert.equal((await unlinkCompanion(f.sheet,group,uuid,f.env)).changed,true);assert.equal(companionLinks(f.char).length,0);
});
test("safe preview does not include private notes and restricted stats",()=>{
  const f=fixture();f.ranks.imp=2;let p=companionPreview(f.imp,player,{plainText:s=>s});
  assert.deepEqual(p.stats,[{label:"Level",value:"3"}]);assert.deepEqual(p.parts,[]);assert.equal(p.lore,"Visible");
  p=companionPreview(f.imp,gm,{plainText:s=>s});assert.equal(p.parts[0].hp,"12/12");
  assert.ok(!JSON.stringify(p).includes("Secret"));
  f.ranks.imp=1;assert.equal(resolveCompanion(uuid,f.env.game.actors,player,f.env.game.users),null);
});
test("explicit native preview preserves token prototype and commits only confirmed position",async()=>{
  const f=fixture();await f.link();f.ranks.imp=2;
  assert.equal((await summonCompanion(f.sheet,group,uuid,f.env)).ok,false);assert.equal(f.created.length,0);
  f.ranks.imp=3;assert.deepEqual(await summonCompanion(f.sheet,group,uuid,f.env),{ok:true,placed:1});
  assert.deepEqual(f.created,[{actorId:"imp",actorLink:false,texture:f.proto.texture,flags:f.proto.flags,level:"floor",x:321,y:456}]);
  f.canvas.tokens.placeTokens=async()=>[];assert.equal((await summonCompanion(f.sheet,group,uuid,f.env)).placed,0);assert.equal(f.created.length,1);
});
test("recheck actor ownership after the preview returns; no token saved if permissions changed",async()=>{
  const f=fixture();await f.link();f.ranks.imp=3;
  f.canvas.tokens.placeTokens=async(d,o)=>{const t=f.token(d[0]);assert.equal(o.preConfirm({document:t}),true);f.ranks.imp=2;return [t];};
  assert.equal((await summonCompanion(f.sheet,group,uuid,f.env)).ok,false);assert.equal(f.created.length,0);
});
test("GM-only requests validate author, current ownership/reference, scene, and replay",async()=>{
  const f=fixture();await f.link();
  assert.equal((await requestCompanionPlacement(f.sheet,group,uuid,f.env)).ok,true);
  const m=f.posted[0];assert.deepEqual(m.whisper,["gm"]);assert.equal(f.created.length,0);
  assert.equal((await fulfillCompanionRequest(m,f.env)).ok,false);
  f.env.game.user=gm;assert.ok(validateCompanionRequest(m,f.env));f.ranks.character=2;
  assert.equal(validateCompanionRequest(m,f.env),null);f.ranks.character=3;
  const old=f.canvas.level;f.canvas.level={id:"different"};assert.equal((await fulfillCompanionRequest(m,f.env)).ok,false);f.canvas.level=old;
  const results=await Promise.all([fulfillCompanionRequest(m,f.env),fulfillCompanionRequest(m,f.env)]);
  assert.equal(results.filter(r=>r.placed===1).length,1);
  assert.equal(m.getFlag(SYS,"companionPlacementRequest").status,"placed");assert.equal(f.created.length,1);
  assert.equal((await fulfillCompanionRequest(m,f.env)).ok,false);assert.equal(f.created.length,1);
});

const req=createRequire(import.meta.url);let JSDOM;try{({JSDOM}=req("jsdom"));}catch{}
const wait=()=>new Promise(r=>setImmediate(r));
test("actual companion panel appears in compact and classic Techniques, uses permissions and keeps links visible outside Edit",{skip:!JSDOM},async()=>{
  const f=fixture();await f.link();let opened=0;f.imp.sheet={render(v){assert.equal(v,true);opened++;}};
  f.imp.system.sb.description='<p>Visible lore</p><section class="secret">SECRET NOTES</section><script>INJECT</script>';
  for(const markup of ['<div class="sw-compact-techniques"><label class="showtoggle"></label></div>','<div class="tab classes" data-tab="classes"><label class="showtoggle"></label></div>']){
    const d=new JSDOM(markup).window.document;const r=d.body;
    f.char.system.isEdit=true;f.ranks.imp=3;renderCompanionSection(f.sheet,r,f.env);renderCompanionSection(f.sheet,r,f.env);
    assert.equal(r.querySelectorAll('.sw-companions').length,1);assert.equal(r.querySelectorAll('[data-sw-companion-drop="daemonologist"]').length,1);
    assert.match(r.textContent,/Imp/);assert.match(r.textContent,/Visible lore/);assert.doesNotMatch(r.textContent,/SECRET NOTES|INJECT/);
    assert.match(r.textContent,/Request GM/);assert.match(r.textContent,/Unlink/);assert.match(r.textContent,/HP 12/);
    const open=Array.from(r.querySelectorAll('button')).find(b=>b.textContent==='Open');open.click();await wait();
    f.char.system.isEdit=false;f.ranks.imp=3;renderCompanionSection(f.sheet,r,f.env);
    assert.equal(r.querySelector('[data-sw-companion-drop]'),null);assert.doesNotMatch(r.textContent,/Unlink/);assert.match(r.textContent,/Summon/);assert.match(r.textContent,/HP 12\/12/);
    f.ranks.imp=1;renderCompanionSection(f.sheet,r,f.env);assert.match(r.textContent,/Linked actor unavailable/);assert.doesNotMatch(r.textContent,/Imp|Visible lore/);
  }
  assert.equal(opened,2);assert.equal(publicLoreText('<span>Public</span><p hidden>Private</p>',new JSDOM('').window.document),'Public');
});
test("GM request card exposes Place only to active GM; clicked button uses native preview",{skip:!JSDOM},async()=>{
  const f=fixture();await f.link();await requestCompanionPlacement(f.sheet,group,uuid,f.env);const m=f.posted[0];
  const d=new JSDOM(m.content).window.document;renderCompanionRequest(m,d.body,f.env);assert.equal(d.querySelector('[data-companion-gm]'),null);
  f.env.game.user=gm;renderCompanionRequest(m,d.body,f.env);const b=d.querySelector('[data-companion-gm="place"]');assert.ok(b&&!b.disabled);b.click();await wait();await wait();assert.equal(f.created.length,1);assert.equal(m.getFlag(SYS,"companionPlacementRequest").status,"placed");
});

test("eligible world NPC/monster requires real player Owner, and the current player must also own",async()=>{
  const f=fixture();
  const other={id:"other",isGM:false};f.env.game.users.set(other.id,other);
  const doc=(id,type,perms,extra={})=>({...f.imp,id,uuid:"Actor."+id,name:id,type,...extra,testUserPermission(u,p){return u.isGM||(perms[u.id]??0)>=(p==="OWNER"?3:2);}});
  const targets=[doc("private","npc",{}),doc("observed","monster",{player:2}),doc("otherParty","npc",{other:3}),doc("ownNPC","npc",{player:3}),doc("ownMonster","monster",{player:3}),doc("pc","character",{player:3}),doc("synthetic","npc",{player:3},{isToken:true}),doc("pack","npc",{player:3},{pack:"world.pack"})];
  f.env.game.actors=new Map(targets.map(x=>[x.id,x]));
  const candidates=()=>companionCandidates(f.env.game.actors,f.env.game.user,f.env.game.users).map(x=>x.id);
  assert.deepEqual(candidates(),["ownMonster","ownNPC"]);
  assert.equal((await linkCompanion(f.sheet,group,"Actor.otherParty",f.env)).ok,false);
  assert.equal((await linkCompanion(f.sheet,group,"Actor.observed",f.env)).ok,false);
  assert.equal((await linkCompanion(f.sheet,group,"Actor.pc",f.env)).ok,false);
  assert.equal((await linkCompanion(f.sheet,group,"Compendium.world.pack.Actor.pack",f.env)).ok,false);
  f.env.game.user=gm;assert.deepEqual(candidates(),["otherParty","ownMonster","ownNPC"]);
  assert.equal((await linkCompanion(f.sheet,group,"Actor.private",f.env)).ok,false);
  assert.equal((await linkCompanion(f.sheet,group,"Actor.otherParty",f.env)).changed,true);
});
test("rendered picker searches, links exactly the selected Actor; links survive Play mode and stale permission is rejected",{skip:!JSDOM},async()=>{
  const f=fixture();const d=new JSDOM('<div class="sw-companion-host"></div>').window.document;
  const host=d.body;
  renderCompanionSection(f.sheet,host,f.env);
  const section=host.querySelector('[data-sw-companion-drop="daemonologist"]').parentElement;
  const picker=section.querySelector('details.sw-companion-picker');picker.open=true;
  const search=picker.querySelector('input');search.value="zzzz";search.dispatchEvent(new d.defaultView.Event('input'));
  assert.match(picker.textContent,/No unlinked eligible/);
  search.value="imp";search.dispatchEvent(new d.defaultView.Event('input'));
  const choice=picker.querySelector('button');assert.match(choice.textContent,/Imp/);choice.click();await wait();
  assert.deepEqual(companionLinks(f.char),[{group,uuid}]);
  f.char.system.isEdit=false;renderCompanionSection(f.sheet,host,f.env);
  assert.match(host.textContent,/Imp/);assert.equal(host.querySelector('.sw-companion-picker'),null);
  f.ranks.imp=2;
  assert.equal((await openCompanion(f.sheet,group,uuid,f.env)).ok,false);
  assert.equal((await requestCompanionPlacement(f.sheet,group,uuid,f.env)).ok,false);
  f.env.game.user=gm;
  assert.equal((await summonCompanion(f.sheet,group,uuid,f.env)).ok,false);
  renderCompanionSection(f.sheet,host,f.env);assert.match(host.textContent,/Linked actor unavailable/);
  assert.doesNotMatch(host.textContent,/Imp/);
  assert.deepEqual(companionLinks(f.char),[{group,uuid}]);
  f.char.system.isEdit=true;renderCompanionSection(f.sheet,host,f.env);
  assert.match(host.textContent,/Unlink/);
});

test("actual character templates have an unconditional Magic tab companion host and a preserved Summoning spell table",{skip:!JSDOM},async()=>{
  const {readFileSync}=await import("node:fs");
  const H=req("handlebars").create();
  H.registerHelper("localize",x=>x);H.registerHelper("sw25MagicPower",()=>8);
  H.registerHelper("selectOptions",()=>new H.SafeString("<option>Daemonologist</option>"));
  H.registerHelper("sw25SchoolBlank",()=>"-");
  H.registerPartial("systems/sw25-ce/templates/actor/parts/actor-spells-daemon.hbs","<ol class='spell-table'><li>Spell</li></ol>");
  for(const name of ["actor-character-compact.hbs","actor-character-sheet.hbs"]){
    const source=readFileSync(new URL("../templates/actor/"+name,import.meta.url),"utf8");
    assert.doesNotThrow(()=>H.precompile(source));
    // Extract the actual Magic anchor and conditional Summoning section, not a synthetic replacement.
    const host=source.match(/<div class="sw-companion-host"><\/div>/)?.[0];
    const original=source.match(/\{\{#if dmshow\}\}[^]*?\{\{\/if\}\}/)?.[0];
    assert.ok(host&&original);
    for(const isEdit of [false,true]){
      const f=fixture();f.char.system.isEdit=isEdit;
      await f.link();
      for(const dmshow of [false,true]){
        const rendered=H.compile(host+original)({dmshow,system:{isEdit,attributes:{dmcast:8}}});
        const dom=new JSDOM(rendered);renderCompanionSection(f.sheet,dom.window.document.body,f.env);
        assert.match(dom.window.document.querySelector(".sw-companion-host").textContent,/Imp/);
        assert.equal(!!dom.window.document.querySelector(".sw-companion-picker"),isEdit);
        if(dmshow){
          assert.match(dom.window.document.querySelector(".sw-magic-class-crest").textContent,/Summoning ArtsDaemonologist/);
          assert.equal(dom.window.document.querySelector('[data-sw-stat="magic.power.dm"]').dataset.roll,"2d6+8");
          assert.ok(dom.window.document.querySelector('.spell-table'));
        }
      }
    }
  }
});

test("native magic sheet render keeps companions in both modes and gives Summoning the owned class artwork", {skip:!JSDOM}, async()=>{
  const {decorateMagicClassHeaders}=await import("../module/sheets/magic-class-headers.mjs");
  const f=fixture();await f.link();
  f.char.items[0].img="modules/sw25-compendium/assets/classes/daemonologist.webp";
  f.char.items[0].system.skilllevel=10;
  // A new DOM on every mode change, as ActorSheet._render really does.
  const H=req("handlebars").create();
  H.registerHelper("localize",x=>x);H.registerHelper("sw25MagicPower",()=>16);
  H.registerHelper("selectOptions",()=>new H.SafeString("<option>Daemonologist</option>"));
  H.registerHelper("sw25SchoolBlank",()=>"-");
  H.registerPartial("systems/sw25-ce/templates/actor/parts/actor-spells-daemon.hbs","<ol class='spell-table'><li>Spell</li></ol>");
  const {readFileSync}=await import("node:fs");
  for(const file of ["actor-character-compact.hbs","actor-character-sheet.hbs"]){
    const source=readFileSync(new URL("../templates/actor/"+file,import.meta.url),"utf8");
    const original=source.match(/\{\{#if dmshow\}\}[^]*?\{\{\/if\}\}/)[0];
    const markup=H.compile('<div class="tab magic active" data-tab="magic"><div class="sw-companion-host"></div>'+original+'</div>');
    for(const isEdit of [false,true,false,true]){
      f.char.system.isEdit=isEdit;
      const dom=new JSDOM(markup({dmshow:true,system:{isEdit,attributes:{dmcast:16}}})),root=dom.window.document.body;
      const label=root.querySelector(".spelllist-label");
      let called=0;label.addEventListener("click",()=>called++);
      decorateMagicClassHeaders(f.char,root);
      renderCompanionSection(f.sheet,root,f.env);
      decorateMagicClassHeaders(f.char,root);
      renderCompanionSection(f.sheet,root,f.env);
      assert.equal(root.querySelectorAll(".sw-companions").length,1);
      assert.equal(root.querySelectorAll(".sw-companion-jump").length,1);
      assert.equal(root.querySelector(".sw-magic-class-crest img").getAttribute("src"),f.char.items[0].img);
      assert.equal(root.querySelector(".sw-magic-class-level").textContent,"Lv. 10");
      assert.ok(root.querySelector(".spell-table"));assert.match(root.querySelector(".sw-companion-host").textContent,/Imp/);
      assert.match(root.querySelector(".sw-companion-host").textContent,/Summon/);
      assert.equal(!!root.querySelector(".sw-companion-picker"),isEdit);
      assert.equal(!!root.querySelector('[data-sw-companion-drop="daemonologist"]'),isEdit);
      assert.equal(root.querySelector(".spelllist-label"),label);label.click();assert.equal(called,1);
      let jumped=0;root.querySelector('[data-sw-companion-group="daemonologist"]').scrollIntoView=()=>jumped++;
      root.querySelector(".sw-companion-jump").click();assert.equal(jumped,1);
      assert.equal(root.querySelector('[data-sw-stat="magic.power.dm"]').dataset.roll,"2d6+16");
    }
  }
});

test("companion panel mounts on final native actor-sheet redraw before scroll is restored",async()=>{
  const {readFileSync}=await import("node:fs");
  const src=readFileSync(new URL("../module/sheets/actor-sheet.mjs",import.meta.url),"utf8");
  const render=src.slice(src.indexOf("async _render(force, options)"),src.indexOf("_sw25RestoreScroll(snap)"));
  assert.match(render,/await super\._render\(force, renderOptions\)[\s\S]*?decorateMagicClassHeaders\(this\.actor, root\)[\s\S]*?renderCompanionSection\(this, root\)[\s\S]*?this\._sw25RestoreScroll\(scrollSnap\)/);
});

test("custom class defines its own companion group, gates at configured level, survives rename and disable",async()=>{
  const {classCompanionDefinition,normalizeCompanionSection}=await import("../module/rules/companion-links.mjs");
  const f=fixture();
  const necro={id:"necro1",type:"skill",name:"Necromancer",system:{skilllevel:1},flags:{[SYS]:{companionSection:{mode:"enabled",title:"Undead Servants",purpose:"Skeletons & spirits",minLevel:3}}}};
  f.char.items.push(necro);
  const id="class-necro1",get=()=>companionGroups(f.char.items,companionLinks(f.char)).find(g=>g.id===id);
  assert.equal(classCompanionDefinition(necro).title,"Undead Servants");
  assert.equal(get().canLink,false);assert.match(get().reason,/level 3/);
  assert.equal((await linkCompanion(f.sheet,id,uuid,f.env)).ok,false);
  necro.system.skilllevel=3;
  assert.equal(get().canLink,true);
  assert.deepEqual(await linkCompanion(f.sheet,id,uuid,f.env),{ok:true,changed:true});
  necro.name="Gravecaller";necro.flags[SYS].companionSection.title="Gravebound";
  assert.equal(get().title,"Gravebound");assert.equal(get().links.length,1);
  assert.equal((await summonCompanion(f.sheet,id,uuid,f.env)).placed,1);
  necro.flags[SYS].companionSection.mode="disabled";assert.equal(get().canLink,false);assert.equal(get().links.length,1);
  assert.equal((await summonCompanion(f.sheet,id,uuid,f.env)).ok,false);
  assert.equal((await requestCompanionPlacement(f.sheet,id,uuid,f.env)).ok,false);
  necro.flags[SYS].companionSection.mode="enabled";assert.equal(get().canLink,true);assert.equal(get().links.length,1);
  f.char.items.pop();assert.equal(get().canLink,false);assert.equal(get().links.length,1);assert.match(get().title,/Former class/);
  assert.equal((await unlinkCompanion(f.sheet,id,uuid,f.env)).changed,true);assert.equal(get(),undefined);
  assert.equal(normalizeCompanionSection({mode:"nonsense",minLevel:999,title:" x "}).minLevel,20);
  const copy={...necro,id:"necro2"};
  assert.notEqual(classCompanionDefinition(necro).id,classCompanionDefinition(copy).id);
});
test("built-in group still uses historic ids; independent class copy has its own group",async()=>{
  const {classCompanionDefinition}=await import("../module/rules/companion-links.mjs");
  const f=fixture();await f.link();
  const cls=f.char.items[0];cls.id="daemon";
  assert.equal(classCompanionDefinition(cls).id,group);
  cls.flags={[SYS]:{slug:"daemonologist",companionSection:{mode:"enabled",title:"Contracted Daemons",minLevel:1}}};
  assert.equal(companionGroups(f.char.items,companionLinks(f.char))[0].title,"Contracted Daemons");
  assert.equal(companionGroups(f.char.items,companionLinks(f.char))[0].links.length,1);
  const copy={...cls,id:"custom",name:"Summoner",flags:{[SYS]:{slug:"daemonologist",companionSection:{mode:"separate",title:"Bound companions"}}}};
  f.char.items.push(copy);
  const groups=companionGroups(f.char.items,companionLinks(f.char));assert.equal(groups.find(g=>g.id==="class-custom").title,"Bound companions");
  assert.equal(groups.find(g=>g.id===group).links.length,1);
});
test("class Item Details editor saves fields without code and immediately drives actor companion rendering",{skip:!JSDOM},async()=>{
  const {renderClassCompanionEditor}=await import("../module/sheets/class-companion-editor.mjs");
  const {readFileSync}=await import("node:fs"),source=readFileSync(new URL("../templates/item/item-skill-sheet.hbs",import.meta.url),"utf8");
  assert.match(source,/<section class="sw-class-companion-editor"><\/section>/);
  const f=fixture();
  let updates=0;
  const cls={id:"necro",name:"Necromancer",type:"skill",isOwner:true,system:{skilllevel:5},flags:{[SYS]:{unchanged:1}},async update(data){updates++;this.flags[SYS].companionSection=data["flags."+SYS+".companionSection"];}};
  f.char.items.push(cls);
  const root=new JSDOM('<section class="sw-class-companion-editor"></section>').window.document.body;
  renderClassCompanionEditor({item:cls,isEditable:true},root);
  const set=(key,value)=>{const field=root.querySelector('[data-companion-field="'+key+'"]');field.value=value;field.dispatchEvent(new root.ownerDocument.defaultView.Event("change",{bubbles:true}));};
  set("mode","enabled");set("title","Undead Servants");set("purpose","Skeletons & spirits");set("minLevel","3");
  root.querySelector(".sw-class-companion-save").click();await wait();
  assert.equal(updates,1);assert.equal(cls.flags[SYS].unchanged,1);
  assert.deepEqual(cls.flags[SYS].companionSection,{mode:"enabled",title:"Undead Servants",purpose:"Skeletons & spirits",minLevel:3});
  for(const mode of [true,false]){
    f.char.system.isEdit=mode;
    const actorRoot=new JSDOM('<div class="sw-companion-host"></div>').window.document.body;
    if(mode)await linkCompanion(f.sheet,"class-necro",uuid,f.env);
    renderCompanionSection(f.sheet,actorRoot,f.env);
    const row=actorRoot.querySelector('[data-sw-companion-group="class-necro"]');
    assert.match(row.textContent,/Undead Servants/);assert.match(row.textContent,/Imp/);assert.match(row.textContent,/Summon/);
    assert.equal(!!row.querySelector(".sw-companion-drop"),mode);
  }
  renderClassCompanionEditor({item:cls,isEditable:false},root);
  assert.equal(root.querySelector(".sw-class-companion-save"),null);assert.ok([...root.querySelectorAll("select,input")].every(e=>e.disabled));
});
