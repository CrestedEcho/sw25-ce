import test from "node:test";
import assert from "node:assert/strict";
import {postTechnique,resolveCard,applyCard} from "../module/rules/technique-ui.mjs";
const sys="sw25-ce";
class Col extends Map { [Symbol.iterator](){return this.values();} }
const set=(target,path,value)=>{const keys=path.split(".");let cur=target;for(const k of keys.slice(0,-1))cur=cur[k]??={};cur[keys.at(-1)]=value;};
const patch=(target,changes)=>{for(const[k,v]of Object.entries(changes))set(target,k,v);};
test("real entrypoints: Post costs nothing, resolve once, apply native effect once, finish stage",async()=>{
 const item={id:"i1",uuid:"Actor.a.Item.i1",type:"enhancearts",name:"Beetleskin",img:"icons/svg/aura.svg",system:{mpcost:3,time:"30 seconds (3 rounds)",description:"Example",aux:true},flags:{[sys]:{slug:"beetleskin"}}};
 let seq=0;
 const effects=new Col();
 const actor={id:"a",uuid:"Actor.a",documentName:"Actor",name:"Test adventurer",isOwner:true,type:"character",system:{mp:{value:18,max:18},hp:{value:22,max:22}},flags:{},items:new Col([[item.id,item]]),effects,
   async update(d){patch(this,d);},async setFlag(s,k,v){set(this,`flags.${s}.${k}`,v);},
   async updateEmbeddedDocuments(kind,docs){for(const d of docs)patch(this.items.get(d._id),d);},
   async createEmbeddedDocuments(kind,docs){assert.equal(kind,"ActiveEffect");return docs.map(d=>{const e={...structuredClone(d),id:"e"+(++seq),async update(p){patch(this,p);}};effects.set(e.id,e);return e;});},
   async deleteEmbeddedDocuments(kind,ids){for(const id of ids)effects.delete(id);}
 };
 const notices=[],messages=[];
 const user={id:"u",isGM:true};
 globalThis.game={user,users:Object.assign([user],{activeGM:user}),settings:{get:()=>null},time:{worldTime:42},combat:{id:"c",started:true,round:2,turn:1},modules:new Map([["status-effects-rings",{active:true}]])};
 globalThis.fromUuid=async uuid=>uuid===actor.uuid?actor:null;
 globalThis.ui={notifications:{warn:s=>notices.push(s),info(){}}};
 globalThis.canvas={tokens:{get:()=>null,placeables:[]}};
 let popupCalls=0,lastPopup,cancelPopup=false,confirmPrereqs=true,gmOverride=false;
 const form={querySelector:k=>k==="[data-tech-confirm]"?{checked:confirmPrereqs}:k==="[data-tech-override]"?{checked:gmOverride}:null,querySelectorAll:()=>[]};
 globalThis.foundry={applications:{api:{DialogV2:{prompt:async cfg=>{popupCalls++;lastPopup=cfg;if(cancelPopup)return null;return cfg.ok.callback(null,{form});}}},ux:{TextEditor:{implementation:{enrichHTML:async s=>s}}}},utils:{escapeHTML:s=>String(s)}};
 globalThis.ChatMessage={getSpeaker:({actor})=>({actor:actor.id}),create:async data=>{
   const m={...structuredClone(data),id:"m"+(++seq),isOwner:true,async setFlag(s,k,v){set(this,`flags.${s}.${k}`,v);}};
   messages.push(m);return m;
 }};
 cancelPopup=true;
 assert.equal(await postTechnique(actor,item),null);
 assert.equal(messages.length,0);assert.equal(actor.system.mp.value,18);
 const reference=await postTechnique(actor,item,{reference:true});
 assert.equal(reference.flags[sys],undefined);
 assert.equal(popupCalls,1);
 cancelPopup=false;gmOverride=true;
 const m=await postTechnique(actor,item);
 assert.equal(popupCalls,2);
 assert.match(lastPopup.content,/data-tech-override/);
 assert.equal(m.flags[sys].techniqueCard.options.override,true);
 assert.doesNotMatch(m.content,/data-tech-override/);
 gmOverride=false;
 assert.equal(m.flags[sys].techniqueCard.stage,"posted");
 assert.equal(actor.system.mp.value,18);assert.equal(effects.size,0);
 const box={querySelector:()=>null,querySelectorAll:()=>[]};
 await resolveCard(m,box);
 assert.equal(popupCalls,2);assert.equal(actor.system.mp.value,15);
 assert.equal(m.flags[sys].techniqueCard.stage,"resolved");
 await resolveCard(m,box);assert.equal(actor.system.mp.value,15);
 await applyCard(m,[{tokenId:null,part:null,outcome:"full"}]);
 assert.equal(m.flags[sys].techniqueCard.stage,"applied");
 assert.deepEqual(m.flags[sys].techniqueCard.applied,["Test adventurer"]);
 assert.equal(effects.size,1);
 const e=[...effects][0];assert.equal(e.changes[0].value,"2");assert.equal(e.duration.units,"rounds");assert.equal(e.duration.value,3);assert.equal(e.start.round,2);assert.equal(e.flags["status-effects-rings"].label,"Beetleskin");
 await applyCard(m,[{tokenId:null,part:null,outcome:"full"}]);assert.equal(effects.size,1);
 assert.deepEqual(notices,[]);
 // Posting a blind preview cannot reveal a result, and a later change of mode cannot
 // publish a previously private result into a different audience.
 game.settings.get=()=>"blindroll";
 const blind=await postTechnique(actor,item);
 await resolveCard(blind,box);
 assert.equal(actor.system.mp.value,15);assert.equal(blind.flags[sys].techniqueCard.stage,"posted");
 game.settings.get=()=>"publicroll";
 await resolveCard(blind,box);assert.equal(actor.system.mp.value,15);
 game.settings.get=()=>"gmroll";
 const whisper=await postTechnique(actor,item);
 game.settings.get=()=>"publicroll";
 await resolveCard(whisper,box);assert.equal(actor.system.mp.value,15);
 assert.match(notices.at(-1),/visibility changed/);
 // Major Essence Weaving: one Mental Power roll supplies the exact capped HP cost.
 game.settings.get=()=>"gmroll";
 actor.items.set("dark",{id:"dark",type:"skill",name:"Dark Hunter",system:{skilllevel:3}});
 actor.system._abilitiesPrepared=true;actor.system.abilities={mnd:{value:12,mod:2}};
 const weaving={id:"hands",uuid:"Actor.a.Item.hands",type:"essenceweave",name:"Soul Tethers Hands I",system:{main:true,hpcost:"2d(9)",description:"Example",applycheck:"-"},flags:{[sys]:{slug:"soul-tethers-hands-i"}}};
 actor.items.set("hands",weaving);
 let rollCount=0;globalThis.Roll=class {constructor(formula){this.formula=formula;this.dice=[{total:11,results:[{result:5},{result:6}]}];this.total=16}async evaluate(){rollCount++;return this}};
 const darkCard=await postTechnique(actor,weaving),confirmed={querySelector:k=>k==="[data-tech-confirm]"?{checked:true}:null,querySelectorAll:()=>[]};
 assert.equal(darkCard.flags[sys].techniqueCard.options.confirmed,true);
 await resolveCard(darkCard,confirmed);
 assert.equal(rollCount,1);assert.equal(actor.system.hp.value,13);assert.equal(darkCard.flags[sys].techniqueCard.stage,"resolved");
});

test("selected non-owner target sends GM request; rejects forged sender and message author, applies once with explicit recipient",async()=>{
 const {requestApply,handleTechniqueSocket}=await import("../module/rules/technique-ui.mjs");
 const u={id:"u",isGM:false},bad={id:"bad",isGM:false},gm={id:"gm",isGM:true};
 const item={id:"song",name:"Morale",type:"magicalsong",system:{type:"song"},flags:{}};
 const src={id:"a",uuid:"Actor.a",name:"Bard",documentName:"Actor",type:"character",isOwner:true,items:new Col([["song",item]]),testUserPermission:user=>user.id==="u"||user.isGM};
 let remoteCreate=0;
 const recipient={id:"b",uuid:"Actor.b",name:"Companion",documentName:"Actor",type:"character",get isOwner(){return game.user.isGM;},system:{},effects:new Col(),async createEmbeddedDocuments(kind,docs){assert.equal(kind,"ActiveEffect");assert.equal(docs[0].system.changes[0].key,"system.attributes.efhitmod");remoteCreate++;return docs;}};
 const tokens=new Col([["tok",{id:"tok",actor:recipient}]]);
 const card={version:2,actorUuid:src.uuid,itemId:item.id,author:"u",stage:"resolved",result:{target:"selected",allowEffect:true,changes:[{key:"system.attributes.efhitmod",value:1}],duration:{rounds:1}}};
 const msg={id:"chat",isOwner:true,author:u,flags:{[sys]:{techniqueCard:card}},async setFlag(s,k,v){set(this,`flags.${s}.${k}`,v);}};
 const users=new Col([["u",u],["bad",bad],["gm",gm]]);users.activeGM=gm;
 let request;const notices=[];
 globalThis.game={user:u,users,messages:new Col([[msg.id,msg]]),settings:{get:()=>null},time:{worldTime:42},combat:{id:"c",started:true,round:2,turn:1},modules:new Map(),socket:{emit:(_event,payload)=>{request=payload;}}};
 globalThis.canvas={scene:{id:"scene"},tokens:{get:id=>tokens.get(id),controlled:[],placeables:[]}};
 u.targets=new Set([tokens.get("tok")]);
 globalThis.fromUuid=async uuid=>uuid===src.uuid?src:null;
 globalThis.ui={notifications:{warn:x=>notices.push(x),info:x=>notices.push(x)}};
 globalThis.foundry={applications:{api:{DialogV2:{prompt:async cfg=>cfg.ok.callback(null,{form:{elements:{"o-0":{value:"full"}}}})}}}};
 globalThis.ChatMessage={getSpeaker:()=>({}),create:async()=>{}};
 await requestApply(msg);
 assert.equal(request.userId,"u");assert.equal(msg.flags[sys].techniqueCard.stage,"resolved");assert.equal(remoteCreate,0);
 game.user=gm;
 await handleTechniqueSocket({...request,userId:"bad"});
 assert.equal(remoteCreate,0);
 msg.author=bad;await handleTechniqueSocket(request);assert.equal(remoteCreate,0);
 msg.author=u;await handleTechniqueSocket({...request,sceneId:"other"});assert.equal(remoteCreate,0);
 await handleTechniqueSocket(request);
 assert.equal(remoteCreate,1);assert.deepEqual(msg.flags[sys].techniqueCard.applied,["Companion"]);
 await handleTechniqueSocket(request);assert.equal(remoteCreate,1);
});
