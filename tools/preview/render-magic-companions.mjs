// Render real spell headers, companion panel and technique hook in both sheet modes.
// NODE_PATH=/path/to/deps node tools/preview/render-fairy-techniques.mjs /tmp/fairy-preview.html
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {fairyContractModel,fairyEligibility} from "../../module/rules/fairy-contract.mjs";
import {spellPowerButton} from "../../module/rules/power-table-ui.mjs";
import {TECHNIQUE_CLASSES} from "../../module/rules/techniques.mjs";
import {hookSheet} from "../../module/rules/technique-ui.mjs";
import {decorateMagicClassHeaders} from "../../module/sheets/magic-class-headers.mjs";
import {renderCompanionSection} from "../../module/sheets/companion-ui.mjs";
import {decorateCompactRows} from "../../module/sheets/compact-row-controls.mjs";
const require=createRequire(import.meta.url),H=require("handlebars"),{JSDOM}=require("jsdom");
const read=p=>fs.readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const hb=H.create();hb.registerHelper("sw25SpellPowerButton",()=>spellPowerButton({rate:10}));
const classItems=Object.values(TECHNIQUE_CLASSES).map((cl,i)=>({id:"class"+i,type:"skill",name:cl.name,system:{skilllevel:5}}));
const techniques=Object.entries(TECHNIQUE_CLASSES).map(([type,cl],i)=>({id:"t"+i,type,name:cl.title+" — example technique",system:{mpcost:3,hpcost:3,type:"song",upget:1,upadd:1,singpoint:13,propname:"Long effect information",resistname:"Optional",rank:2}}));
const keys=["earth","water","fire","wind","light","dark"];
const spells=["Basic","Light","Water","Earth","Fire","Wind","Special","Dark"].map((k,i)=>({id:"s"+i,_id:"s"+i,type:"spell",name:k+" example spell",system:{type:"fairy",fairytype:k==="Basic"?"basefairy":k==="Special"?"specialfairy":"propfairy",fairyprop:"fairy"+k.toLowerCase(),level:1,description:"<p>Example expanded description.</p>"}}));
class Collection extends Map{[Symbol.iterator](){return this.values();}}
const edit=process.argv[3]!=="play";
const items=[{id:"daemon-class",type:"skill",name:"Daemonologist",img:"daemonologist.webp",system:{skilllevel:10}},...classItems,...techniques,...spells,{id:"fr",type:"skill",name:"Fairy Tamer",system:{skilllevel:5}}];
const actor={type:"character",isOwner:true,testUserPermission:()=>true,system:{isEdit:edit,attributes:{fairy:Object.fromEntries(keys.map((k,j)=>[k,j!==3]))},mp:{value:30,max:30},hp:{value:35,max:35}},items:new Collection(items.map(i=>[i.id,i])),flags:{"sw25-ce":{companionLinks:[{group:"daemonologist",uuid:"Actor.imp"}],techniqueState:{geograph:{caps:{ten:3,chi:3,jin:3}},sustained:{itemId:"t1"},mounted:"Armored mountain horse",transformed:true}}}};
const contract=hb.compile(read("templates/actor/parts/actor-fairy-contract.hbs"))({contract:fairyContractModel(actor)});
const fairy=hb.compile(read("templates/actor/parts/actor-spells-fairy.hbs"))({isOwner:true,system:{isEdit:true},fairyRows:spells.map((item,i)=>({item,row:{mp:"3 MP",timing:"Major",checkHint:"Cast roll",hasPower:i===5},gate:fairyEligibility(actor,item),canOverride:i%2===0}))});
const technical=techniques.map(item=>`<div class="panel"><ol class="items-list"><li class="items-header"><a class="item-create" data-type="${item.type}">New</a></li><li class="item" data-item-id="${item.id}"><div class="flexrow"><div class="item-name"><div class="item-image"><a class="rollable"><img /></a></div><h4 class="item-label">${item.name}</h4></div><div class="item-prop">Old value</div><div class="item-controls"><a class="item-edit">Edit</a><a class="item-delete">Delete</a></div></div><div class="item-description" style="display:none">Details</div></li></ol></div>`).join("");
hb.registerHelper("localize",x=>x);
hb.registerHelper("sw25MagicPower",()=>16);
hb.registerHelper("selectOptions",()=>new hb.SafeString("<option>Auto (Daemonologist)</option>"));
hb.registerHelper("sw25SchoolBlank",()=>"-");
hb.registerPartial("systems/sw25-ce/templates/actor/parts/actor-spells-daemon.hbs","<ol class='spell-table'><li>Blood Branded</li></ol>");
const original=read("templates/actor/actor-character-compact.hbs").match(/\{\{#if dmshow\}\}[^]*?\{\{\/if\}\}/)[0];
const daemon=hb.compile(original)({dmshow:true,system:{isEdit:edit,attributes:{dmcast:16}}});
const dom=new JSDOM('<form class="sw25 sw25v2-form sw25-compact-form"><section class="sw25v2 sw25v2-pc sw-compact"><div class="eqc-main sw-cp-shell"><div class="sw-cp-main"><div class="tab magic active" data-tab="magic"><div class="sw-companion-host"></div><div class="panel school item">'+contract+'<div class="spelllist-description">'+fairy+'</div></div><div class="sw-compact-techniques">'+technical+'</div>'+daemon+'</div></div></div></section></form>');
globalThis.document=dom.window.document;const user={id:"gm",isGM:true},player={id:"p",isGM:false};
const imp={id:"imp",uuid:"Actor.imp",documentName:"Actor",type:"monster",name:"Imp",img:"imp.webp",testUserPermission:()=>true,system:{sb:{level:3,description:"A linked creature.",parts:[{name:"Body",hp:12,mp:7}]}}};
globalThis.game={user,users:new Map([["gm",user],["p",player]]),actors:new Map([["imp",imp]])};
globalThis.CONFIG={Token:{documentClass:{canUserCreate:()=>true}}};
const root=document.querySelector(".sw-compact"),sheet={actor,isEditable:true,_compactModel:{pins:["item:s0","item:t0"],rows:items.map(i=>({key:"item:"+i.id}))}};
decorateCompactRows(sheet,root);hookSheet(sheet,root);hookSheet(sheet,root);decorateCompactRows(sheet,root);decorateMagicClassHeaders(actor,root);renderCompanionSection(sheet,root);
const css=JSON.parse(read("system.json")).styles.filter(p=>p.startsWith("css/")).map(read).join("\n");
// Foundry default button width is important to reproduce the reported squeeze.
const base="*{box-sizing:border-box}button{width:100%;margin:0 1px;font:inherit}body{margin:0;background:#ede6d9;font-family:Arial,sans-serif;font-size:13px}.sw-cp-shell{width:100%;container-type:inline-size}.sw25v2.sw25v2-pc{padding:0}.sw-cp-main{overflow:visible!important}";
const html='<!doctype html><html><head><meta charset="utf-8"><style>'+base+'\n'+css+'</style></head><body>'+document.body.innerHTML+'</body></html>';
fs.writeFileSync(path.resolve(process.argv[2]??"/tmp/fairy-preview.html"),html);
