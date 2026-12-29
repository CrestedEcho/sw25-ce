/** Source-audited standard adventurer combat feat progression.
 * Core I p265; II pp209–211; III pp204–205; Battle Mastery pp14–15, 43.
 * Vagrant alternate grants are manual overrides (OPB pp138–139); never infer one.
 */
export const FEAT_PROGRESSION={
 fighter:[[7,"toughness"],[13,"battle-master"]],grappler:[[1,"chain-attack"],[7,"counter"],[13,"battle-master"]],
 "battle-dancer":[[7,"cleansing-dance"],[13,"battle-master"]],fencer:[],marksman:[],
 sorcerer:[[11,"rune-master"]],conjurer:[[11,"rune-master"]],priest:[[11,"rune-master"]],artificer:[[11,"rune-master"]],
 "fairy-tamer":[[11,"rune-master"]],druid:[[11,"rune-master"]],daemonologist:[[11,"rune-master"]],"abyss-gazer":[[11,"rune-master"]],bibliomancer:[[11,"rune-master"]],
 scout:[[5,"treasure-hunt"],[7,"fast-action"],[9,"shadow-sneak"],[12,"treasure-master"],[15,"skill-master"]],
 ranger:[[5,"survivability"],[7,"indomitable"],[9,"potion-master"],[12,"shukuchi"],[15,"run-and-gun"]],
 sage:[[5,"keen-eyes"],[7,"weakness-exploit"],[9,"mana-save"],[12,"mana-resistance"],[15,"sages-wisdom"]],
 enhancer:[],bard:[],rider:[],alchemist:[],tactician:[],geomancer:[],"dark-hunter":[],heritor:[]
};
export const BONUS_FEATS=["decoy-attack-i","repeated-strike-i","aimed-attack-i","power-strike-i","taunting-strike-i","lethal-strike-i","mana-strike"];
export const VAGRANT_BONUS_FEATS=["shadow-step-i","desperate-strike-i","herald-strike","wild-strike-i"];
const F="sw25-ce",clean=x=>String(x??"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
export const featSlug=i=>clean(i?.flags?.[F]?.slug??i?.name);
export const classSlug=featSlug;
export const featFlags=i=>i?.flags?.[F]??{};
export const itemId=i=>i?.id??i?._id;
export const classLevel=i=>Number(i?.system?.skilllevel)||0;
export const isBonusFeat=i=>i?.system?.featSource==="bonus"||!!featFlags(i).featBonusClass;
export const isCanonicalGrant=i=>!!Object.values(FEAT_PROGRESSION).flat().find(g=>g[1]===featSlug(i));
export const featLabel=slug=>slug==="sages-wisdom"?"Sage's Wisdom":String(slug??"").split("-").map(x=>x==="s"?"'s":x[0]?.toUpperCase()+x.slice(1)).join(" ").replace(/ '\s*s/i,"'s");
export function classFeatProgression(cls){
 const key=classSlug(cls), canonical=FEAT_PROGRESSION[key]??[],raw=cls?.system?.autoFeats??[];
 const flags=featFlags(cls),overrides=flags.grantOverrides??{},choices=flags.choices??{};
 const list=canonical.map(([level,ref])=>({level,ref,raw:true}));
 for(const g of Array.isArray(raw)?raw:Object.values(raw)){
  if(!g||g.choose||(g.kind??"feat")!=="feat")continue;
  const ref=g.ref??g.uuid;if(!ref)continue;
  if(!list.some(x=>x.ref===ref))list.push({level:Number(g.level)||1,ref,level_max:g.level_max,when:g.when,name:g.name,raw:false});
 }
 for(const g of overrides.add??[])if((g.kind??"feat")==="feat"&&g.ref&&!list.some(x=>x.ref===g.ref))list.push({level:1,ref:g.ref,raw:false});
 return list.map(g=>({...g,blocked:(overrides.block??[]).includes(g.ref),condition:!g.when||Object.entries(g.when).every(([k,v])=>[].concat(v).map(String).includes(String(choices[k]??"")))})).sort((a,b)=>a.level-b.level||a.ref.localeCompare(b.ref));
}
const byRef=(item,ref)=>featSlug(item)===ref||featFlags(item).autoFrom?.ref===ref||featFlags(item).autoFrom?.uuid===ref||itemId(item)===ref.split(".").at(-1);
export function featAudit(items=[]){
 const all=[...items],classes=all.filter(i=>i.type==="skill"&&classLevel(i)>0),feats=all.filter(i=>i.type==="combatability"&&!featFlags(i).fromRace);
 const groups=classes.map(cls=>{
  const id=itemId(cls),level=classLevel(cls),key=classSlug(cls);
  const entries=classFeatProgression(cls).map(g=>{
   const earned=level>=g.level&&(g.level_max==null||level<=Number(g.level_max))&&g.condition&&!g.blocked;
   const copies=feats.filter(i=>byRef(i,g.ref)),attached=copies.find(i=>i.system.featSource==="auto"),existing=attached??copies[0];
   const status=g.blocked?"GM override":!g.condition?"Condition not met":!earned?"Future grant":attached?"Granted":existing?"Review assignment":"Missing grant";
   return {...g,source:cls.name,classId:id,classKey:key,earned,status,existing,attached,duplicate:copies.length>1};
  });
  return {id,name:cls.name,key,level,known:Object.hasOwn(FEAT_PROGRESSION,key),entries};
 });
 // Count unique earned ref, shared by multiple classes, once.
 const allEntries=groups.flatMap(g=>g.entries),eligible=[...new Map(allEntries.filter(g=>g.earned).map(g=>[g.ref,g])).values()];
 return {groups,entries:allEntries,earned:eligible.length,present:eligible.filter(g=>g.attached).length,missing:eligible.filter(g=>!g.attached).length,
  duplicate:eligible.filter(g=>g.duplicate).length,unreviewed:groups.filter(g=>!g.known).length};
}
export function activeAutoGrant(item,items){
 const sources=featFlags(item).featGrantSources;
 if(!isCanonicalGrant(item)&&!Array.isArray(sources))return true;
 return featAudit(items).entries.some(g=>g.earned&&byRef(item,g.ref));
}
export function activeBonusGrant(item,items){
 if(!isBonusFeat(item))return true;
 const source=featFlags(item).featBonusClass;
 return [...items].some(c=>c.type==="skill"&&classSlug(c)==="battle-dancer"&&classLevel(c)>0&&(!source||itemId(c)===source));
}
/** Replacement ranks, BM p18 (only when next general learning slot is earned).
 * Class prerequisites use the actual class level, not overall Adventurer level.
 */
const R=(next,level,classes=null,adv=null,count=1)=>({next,level,classes,adv,count});
const B=["battle-dancer"],FF=["fighter","battle-dancer"],GFB=["grappler","fencer","battle-dancer"],FB=["fencer","battle-dancer"];
export const REPLACEMENTS={
 "additional-songs-i":R("additional-songs-ii",7,["bard"]),"additional-songs-ii":R("additional-songs-iii",13,["bard"]),
 "aimed-attack-i":R("aimed-attack-ii",7),"aimed-attack-ii":R("aimed-attack-iii",11),
 "armor-piercer-i":R("armor-piercer-ii",9,["grappler"]),"cleave-i":R("cleave-ii",9,FF),
 "cover-i":R("cover-ii",7),"critical-cast-i":R("critical-cast-ii",11),"decoy-attack-i":R("decoy-attack-ii",9),
 "enhanced-evocations-i":R("enhanced-evocations-ii",9,["alchemist"]),"evasive-maneuvers-i":R("evasive-maneuvers-ii",9,FB),
 "ever-changing-i":R("ever-changing-ii",13,GFB),"guardian-i":R("guardian-ii",9),"improved-throw-i":R("improved-throw-ii",9,["grappler"]),
 "infight-i":R("infight-ii",9,["grappler"]),"lethal-strike-i":R("lethal-strike-ii",7),"lethal-strike-ii":R("lethal-strike-iii",11,FB),
 "pinpoint-attack-i":R("pinpoint-attack-ii",13),"power-strike-i":R("power-strike-ii",9,["fighter","grappler","battle-dancer"]),
 "power-strike-ii":R("power-strike-iii",15,["fighter"]),"powerful-magic-i":R("powerful-magic-ii",10,["wizard"],11,2),
 "repeated-strike-i":R("repeated-strike-ii",7,["fencer","fighter","battle-dancer"]),"tail-swing-i":R("tail-swing-ii",9),
 "taunting-strike-i":R("taunting-strike-ii",7,FB),"throwing-i":R("throwing-ii",5),"violentcast-i":R("violentcast-ii",13)
};
export function replacementFor(item,items,adv){
 const r=REPLACEMENTS[featSlug(item)];if(!r||featFlags(item).homebrew)return null;
 if(isBonusFeat(item)&&r.next==="power-strike-iii")return null;
 if(r.adv&&adv<r.adv)return null;
 const cs=[...items].filter(i=>i.type==="skill"&&classLevel(i)>=r.level);
 if(!r.classes)return adv>=r.level?r:null;
 if(isBonusFeat(item))return cs.some(c=>classSlug(c)==="battle-dancer"&&r.classes.includes("battle-dancer"))?r:null;
 return cs.filter(c=>r.classes.includes(classSlug(c))||(r.classes.includes("wizard")&&c.system?.skilltype==="magicuserskill")).length>=r.count?r:null;
}
export function planFeatReplacements(items,priorAdv,adv){
 if(!Number.isFinite(priorAdv)||!Number.isFinite(adv)||Math.floor((adv+1)/2)<=Math.floor((priorAdv+1)/2))return [];
 const all=[...items],lastSlot=Math.floor((adv+1)/2)*2-1;
 return all.filter(i=>i.type==="combatability"&&(i.system.featSource==="slot"||isBonusFeat(i))&&Number(i.system.featLevel||1)<lastSlot&&Number(featFlags(i).featLastUpgrade||0)<lastSlot)
 .map(i=>({item:i,upgrade:replacementFor(i,all,lastSlot),slot:lastSlot})).filter(p=>p.upgrade&&!all.some(i=>i.type==="combatability"&&featSlug(i)===p.upgrade.next));
}
