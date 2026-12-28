import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {normalizeCompanionLinks,companionGroups,companionLinks,resolveCompanion,companionPreview,COMPANION_FLAG} from "../module/rules/companion-links.mjs";
import {handleCompanionDrop,unlinkCompanion,summonCompanion,requestCompanionPlacement,validateCompanionRequest,fulfillCompanionRequest,renderCompanionSection,renderCompanionRequest,publicLoreText} from "../module/sheets/companion-ui.mjs";
const SYS="sw25-ce",group="daemonologist",uuid="Actor.imp";
const player={id:"player",isGM:false,can:()=>true},gm={id:"gm",isGM:true,can:()=>true};
function fixture(){
  const ranks={character:3,imp:2};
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
  f.ranks.imp=2;
  assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).changed,true);
  assert.deepEqual(companionLinks(f.char),[{group,uuid}]);assert.equal(f.imp.flags,undefined);
  assert.equal((await handleCompanionDrop(f.sheet,event,{type:"Actor",uuid},f.env)).changed,false);
  assert.equal((await unlinkCompanion(f.sheet,group,uuid,f.env)).changed,true);assert.equal(companionLinks(f.char).length,0);
});
test("safe preview does not include private notes and restricted stats",()=>{
  const f=fixture();let p=companionPreview(f.imp,player,{plainText:s=>s});
  assert.deepEqual(p.stats,[{label:"Level",value:"3"}]);assert.deepEqual(p.parts,[]);assert.equal(p.lore,"Visible");
  p=companionPreview(f.imp,gm,{plainText:s=>s});assert.equal(p.parts[0].hp,"12/12");
  assert.ok(!JSON.stringify(p).includes("Secret"));
  f.ranks.imp=1;assert.equal(resolveCompanion(uuid,f.env.game.actors,player),null);
});
test("explicit native preview preserves token prototype and commits only confirmed position",async()=>{
  const f=fixture();await f.link();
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
    f.char.system.isEdit=true;f.ranks.imp=2;renderCompanionSection(f.sheet,r,f.env);renderCompanionSection(f.sheet,r,f.env);
    assert.equal(r.querySelectorAll('.sw-companions').length,1);assert.equal(r.querySelectorAll('[data-sw-companion-drop="daemonologist"]').length,1);
    assert.match(r.textContent,/Imp/);assert.match(r.textContent,/Visible lore/);assert.doesNotMatch(r.textContent,/SECRET NOTES|INJECT|HP 12/);
    assert.match(r.textContent,/Request GM/);assert.match(r.textContent,/Unlink/);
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
