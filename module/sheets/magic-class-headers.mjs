/** Keep native spell label / casting controls alive; only decorate their presentation.
 * The spell label's existing click listener remains attached to the same DOM node. */
import {classCompanionDefinition} from "../rules/companion-links.mjs";
import {schoolClass,schoolSkillName} from "../rules/school-class.mjs";
const SCHOOLS={
  sc:{names:["Sorcerer"],color:"#425b83",caption:"Sorcerer",icon:"truespeech"},
  cn:{names:["Conjurer"],color:"#685174",caption:"Conjurer",icon:"spiritualism",group:"conjurer"},
  wz:{names:[],color:"#465f79",caption:"Deep Magic",icon:"spell"},
  pr:{names:["Priest"],color:"#816537",caption:"Priest",icon:"divination"},
  mt:{names:["Artificer"],color:"#426777",caption:"Artificer",icon:"magitech"},
  fr:{names:["Fairy Tamer"],color:"#395947",caption:"Fairy Tamer · daily elemental contracts",icon:"fairy",group:"fairy-tamer"},
  dr:{names:["Druid"],color:"#426447",caption:"Druid",icon:"growth"},
  dm:{names:["Daemonologist","Demonologist"],color:"#73444a",caption:"Daemonologist · Daemons & contracts",icon:"spiritualism",group:"daemonologist"},
  ab:{names:["Abyssal Sorcerer","Abyssalist"],color:"#55405f",caption:"Abyssal Magic",icon:"spiritualism"},
  bm:{names:["Bibliomancer"],color:"#76613e",caption:"Bibliomancer",icon:"skill"}
};
const norm=s=>String(s??"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-");
export function decorateMagicClassHeaders(actor,root){
  if(actor?.type!=="character"||!root?.querySelectorAll)return;
  const doc=root.ownerDocument;
  for(const head of root.querySelectorAll(".tab.magic .school-head")){
    const school=head.querySelector('[data-sw-stat^="magic.power."]')?.dataset.swStat?.split(".").at(-1);
    const config=SCHOOLS[school], label=head.querySelector(".spelllist-label");
    if(!config||!label)continue;
    const classes=Array.from(actor.items??[]).filter(i=>i.type==="skill"&&config.names.some(name=>[norm(i.name),norm(i.flags?.["sw25-ce"]?.slug)].includes(norm(name))));
    const items=[...(actor.items??[])];
    const selected=schoolSkillName(actor.system??{},items,school);
    const skill=items.find(i=>i.type==="skill"&&i.name===selected)??schoolClass(items,school)??classes.sort((a,b)=>Number(b.system?.skilllevel??0)-Number(a.system?.skilllevel??0))[0];
    const title=label.querySelector("strong")?.textContent??label.textContent.trim();
    const caption=label.querySelector("small")?.textContent??config.caption;
    const original=label.querySelector("img")?.getAttribute("src");
    const fallback=original?.includes("/assets/icons/")?original:`systems/sw25-ce/assets/icons/${config.icon}.svg`;
    const art=doc.createElement("img");art.alt="";art.src=skill?.img||fallback;
    art.addEventListener("error",()=>{if(art.getAttribute("src")!==fallback)art.src=fallback;},{once:true});
    const texts=doc.createElement("span");texts.className="sw-magic-class-text";
    const strong=doc.createElement("strong");strong.textContent=title;const small=doc.createElement("small");small.textContent=caption;
    texts.append(strong,small);
    label.replaceChildren(art,texts);label.classList.remove("ribbon");label.classList.add("sw-magic-class-crest");
    head.classList.add("sw-magic-class-head");head.style.setProperty("--sw-magic-class-color",config.color);
    const level=Number(skill?.system?.skilllevel)||0;
    if(level&&!head.querySelector(".sw-fairy-level,.sw-magic-class-level")){
      const badge=doc.createElement("span");badge.className="sw-magic-class-level";badge.textContent="Lv. "+level;label.after(badge);
    }
    const companion=classCompanionDefinition(skill);
    if(companion)head.dataset.swCompanionJumpGroup=companion.id;
    else delete head.dataset.swCompanionJumpGroup;
  }
}
