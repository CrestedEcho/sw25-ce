import {COMPANION_CLASS_FLAG,companionSectionConfig,defaultCompanionGroup,normalizeCompanionSection} from "../rules/companion-links.mjs";
const SYS="sw25-ce";
const el=(d,tag,cls,t)=>{const e=d.createElement(tag);if(cls)e.className=cls;if(t!=null)e.textContent=t;return e;};
/** Native class Item Details; explicit Save, no nested form and no automatic
 * Actor changes. This setting travels with an Item when copied/imported. */
export function renderClassCompanionEditor(sheet,root){
  const item=sheet.item??sheet.document,host=root?.querySelector?.(".sw-class-companion-editor");
  if(item?.type!=="skill"||!host)return;
  const d=host.ownerDocument,cfg=companionSectionConfig(item),base=defaultCompanionGroup(item),editable=!!sheet.isEditable&&item.isOwner!==false;
  host.replaceChildren(el(d,"h4",null,"Companions & summons"));
  host.append(el(d,"p","hint","Choose whether this class creates a dedicated group for linked creatures. This organizes existing actors only; class rules and summoning costs remain manual."));
  const fields=el(d,"div","sw-class-companion-fields");
  const label=(name,field)=>{const l=el(d,"label");l.append(el(d,"span",null,name),field);fields.append(l);return field;};
  const select=el(d,"select");select.dataset.companionField="mode";
  for(const [value,name] of [["default",base?"Default — "+base.purpose:"Default — no class section"],["enabled","Enable companion section"],["separate","Enable independent section (class copy)"],["disabled","Disable companion section"]]){
    if(value==="separate"&&!base&&cfg.mode!=="separate")continue;
    const opt=el(d,"option",null,name);opt.value=value;select.append(opt);
  }
  select.value=cfg.mode;label("Section",select);
  const title=el(d,"input");title.type="text";title.maxLength=80;title.value=cfg.title;title.placeholder=base?.title??item.name+" companions";title.dataset.companionField="title";label("Section title",title);
  const purpose=el(d,"input");purpose.type="text";purpose.maxLength=160;purpose.value=cfg.purpose;purpose.placeholder=base?.purpose??"e.g. undead servants";purpose.dataset.companionField="purpose";label("Subtitle / purpose",purpose);
  const level=el(d,"input");level.type="number";level.min=1;level.max=20;level.step=1;level.value=cfg.minLevel;level.dataset.companionField="minLevel";label("Unlock at class level",level);
  host.append(fields);
  const status=el(d,"p","hint"),save=el(d,"button","sw-class-companion-save","Save companion settings");save.type="button";
  const refresh=()=>{
    const custom=["enabled","separate"].includes(select.value);
    select.disabled=!editable;for(const e of [title,purpose,level])e.disabled=!editable||!custom;
    status.textContent=select.value==="disabled"?"Existing links are kept, but new links and class summon controls are disabled.":
      select.value==="default"?(base?"Uses the standard "+base.purpose+" section.":"No class-specific section. Other Companions remains available."):
      "Existing links stay with their group. A separate section is unique to this class item.";
  };
  for(const field of [select,title,purpose,level]){
    field.addEventListener("change",ev=>{ev.stopPropagation();refresh();});
    field.addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();ev.stopPropagation();}});
  }
  host.append(status);
  if(editable){
    host.append(save);
    save.addEventListener("click",async ev=>{
      ev.preventDefault();ev.stopPropagation();if(save.disabled||!sheet.isEditable||item.isOwner===false)return;
      save.disabled=true;
      try{
        const next=normalizeCompanionSection({mode:select.value,title:title.value,purpose:purpose.value,minLevel:level.value});
        await item.update({[`flags.${SYS}.${COMPANION_CLASS_FLAG}`]:next});
        status.textContent="Saved. The character’s Magic & Techniques tab reflects this class setting.";
        globalThis.ui?.notifications?.info?.("Companion settings saved.");
      }catch(e){status.textContent="Could not save companion settings.";globalThis.ui?.notifications?.warn?.(status.textContent);}
      finally{save.disabled=false;}
    });
  }
  refresh();
}
