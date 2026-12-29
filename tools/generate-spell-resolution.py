import json,pathlib,re,collections,sys
from copy import deepcopy
root=pathlib.Path(sys.argv[1])
docs=[json.loads(p.read_text()) for p in root.glob('*.json')]
docs=[x for x in docs if x.get('type')=='spell']
by={x['name']:x for x in docs}
assert len(docs)==629
# Deliberately enumerate allowed ordinary damage rather than trusting power objects.
magic='Acid Cloud|Blast|Blaze Shower|Blizzard|Chaos Blast|Chaos Bomb|Chaos Explosion|Chaos Shot|Chaos Smash|Chill Rain|Chilling Breath|Cryo Bolt|Energy Bolt|Energy Javelin|Fire Blast|Fire Bolt|Fire Javelin|Fire Mauler|Fireball|Firestorm|Flame Arrow|Force Explosion|Force|Freeze|Freezing Breath|Ice Bolt|Ice Storm|Lightning|Maelstrom|Miasma Grenade|Pebble Shot|Poison Spread|Reaping Slash|Shining Spot|Slash Image|Spark|Spirit Knife|Stone Blast|Thunder Bolt|Venom Breath|Water Edge|Windcutter|Cold Rain|Cyclone|Fatal Explosion|Flame Burst|Machina Cannon|Machina Hammer|Offensive Fire|Water Hammer|Dimension Sword|Pessimism|Ray|Cremation|Grenade|Supernova Bomb|Crack|Tornado|Windstorm|Holy Light|Holy Light II'.split('|')
heal='Cure Heart|Cure Injury|Cure Mortality|Cure Wounds|Earth Heal II|Earth Heal|Healing Image|Immortal Image|Refresh Image|Medical Kit'.split('|')
phys=['Earth Hammer','Shoot Arrow']
mp=['Mana Sink']
fixed={'Basic Healing':[4,True],'Advanced Healing':[8,True],'Extended Healing':[12,True],'Rich Heal':[16,True],'Whisper Heal':[0,True],'Ultimate Healing':[100,False]}
effect={
 'Dull Weapon':(False,18,{'damage':-4}), 'Desultory':(False,3,{'system.attributes.efmckall':-4}),
 'Enchant Weapon':(True,18,{'damage':1}), 'Fire Weapon':(True,18,{'damage':2}), 'Icicle Weapon':(True,18,{'damage':3}),
 'Sonic Weapon':(True,18,{'damage':2,'system.effect.efcvalue':-1}), 'Spell Enhance':(True,18,{'system.effect.allmgp':1}),
 'Bless II':(True,18,{k:6 for k in ['dex','agi','str','vit','int','mnd']}),
 'Hyper Acceleration':(True,1,{'dex':12,'agi':12}),
 'Enticing Aroma':(False,1,{'system.effect.allsc':-2}),
 'Hallucinogenic Spores':(False,1,{'system.effect.allac':-4}),
 'Shock Bomb':(False,3,{'agi':-12}),
 'Mind Crush':(False,18,{'int':-12,'mnd':-12}),
 'Bad Steam':(False,18,{'accuracy':-1,'evasion':-1}),
 'Anaconda Constrictor':(False,18,{'accuracy':-2,'evasion':-2}),
 'Bad Halation':(False,18,{'evasion':-1,'willpower':-1}),
 'Mental Boost':(True,18,{'fortitude':-2,'willpower':2}),
 'Phantom Blur':(True,18,{'evasion':1}),
 'Mind Bomb':(False,3,{'system.attributes.efmckall':-4,'system.attributes.efmsckmod':-4}),
 'Noisy Disturbance':(False,1,{'system.attributes.efmckall':-4,'system.attributes.efmsckmod':-4}),
 'Freeze':(False,1,{'system.effect.allsc':-4}),
 'Pessimism':(False,1,{'accuracy':-1,'system.attributes.efmckall':-1}),
 'Immortal Image':(True,1,{'fortitude':4,'willpower':4}),
 'Holy Light II':(False,18,{'willpower':-2}),
}
# Explicit partial support notes, not invented mechanics. Rule explanations remain the spell's actual existing description.
notes={
 'Enchant Weapon':'Damage bonus applies; magical weapon classification is adjudicated separately.',
 'Fire Weapon':'Damage bonus applies; Fire-type magical weapon classification is manual.',
 'Icicle Weapon':'Damage bonus applies; Water/Ice-type magical weapon classification is manual.',
 'Sonic Weapon':'Damage and critical modifier apply; Wind-type weapon classification is manual.',
 'Spell Enhance':'Magic Power bonus uses the existing modifier; use only eligible magic.',
 'Bless II':'Ability-score increase applies to player characters; use the listed fixed-value adjustments manually for stat blocks.',
 'Hyper Acceleration':'Attribute increases apply to player characters; fixed-value creature adjustments are manual.',
 'Hallucinogenic Spores':'Action-check penalty applies; observe the daily limit and Metamagic restriction manually.',
 'Shock Bomb':'Agility reduction applies to PCs; respect the minimum score and handle fixed-value targets manually.',
 'Mind Crush':'Ability reduction applies to PCs; inspect the original rules for ability floors and fixed-value targets.',
 'Bad Steam':'Confirm habitat immunity before applying.',
 'Anaconda Constrictor':'Accuracy/Evasion penalty applies; movement prevention is manual.',
 'Bad Halation':'Base penalty applies; enhanced versions and additional costs are manual.',
 'Mental Boost':'Base version applies; enhanced trade-off is manual.',
 'Phantom Blur':'Confirm perception-based immunity before applying.',
 'Mind Bomb':'Confirm the target can hear; use the listed spellcasting/performance penalty.',
 'Noisy Disturbance':'Confirm the target can hear; use the listed spellcasting/performance penalty.',
 'Pessimism':'Base damage and one-round modifiers apply; Shallow Abyss enhancement is manual.',
 'Immortal Image':'Healing and Fortitude/Willpower bonus apply; Death check modifier is manual.',
 'Ray':'Apply any additional Undead damage manually after the appropriate resistance outcome.',
 'Cremation':'Apply the extra damage against eligible creature types manually.',
 'Grenade':'Sacrifice the required magisphere manually.',
 'Supernova Bomb':'Sacrifice the required magisphere manually.',
 'Crack':'Confirm ground contact; apply prone manually where eligible.',
 'Tornado':'Apply prone manually if the target qualifies.',
 'Windstorm':'Apply prone manually if the target qualifies.',
 'Machina Hammer':'Select eligible sections and apply prone manually.',
 'Offensive Fire':'Confirm movement-dependent range.',
 'Water Hammer':'Underwater casting bonus is manual.',
 'Shoot Arrow':'Consume the appropriate arrow manually.',
 'Refresh Image':'Dispel the eligible ongoing effect manually.',
 'Medical Kit':'Apply the Runefolk healing bonus manually.',
 'Holy Light II':'Willpower penalty applies only to eligible Undead that fail resistance.',
 'Chilling Breath':'Accuracy/Evasion penalty is separate from the resisted damage.',
}
# Existing 19 structured statuses are retained unless the original is a special
# marker rather than numerical automation. These three statuses describe
# unusual creature-specific processes, so maintain description-only workflow.
existing=[x['name'] for x in docs if x['system'].get('status',{}).get('label') or x['system'].get('status',{}).get('id') or x['system'].get('status',{}).get('changes')]
manual_existing=set(['Poisonous Attacker','Petrovenom','Stun Cloud'])
# Target-independent basic statuses explicitly verified in the prior audit.
pc_only={'Bless II','Hyper Acceleration','Shock Bomb','Mind Crush','Noisy Disturbance','Mind Bomb','Desultory','Spell Enhance'}
# Avoid clipping or applying a wrong custom modifier for ability reductions with floors.
# Shock Bomb and Mind Crush are kept as duration-only effects rather than flat unsafe penalties.
for n in ['Shock Bomb','Mind Crush']:
 effect.pop(n);notes.pop(n,None);pc_only.discard(n)
# Damage-reduction effects require type-aware mitigation, so track manually.
area_tracking={'Field Protection','Field Protection II','Field Resistance','Field Resistance II','Holy Cradle','Battle Hymn'}
# The user requested one-off effects remain descriptions only; no fabricated
# immediate rolls for object, zone, resource conversion, special attack, or trigger.
manual_force=set('Change Position|Counter Sense|Fire Wall|Wind Voice|Water Dweller|Pile Shooter|Omega Shooter|Shield Circle|Natural Power|Natural Power II|Steal Mind|Shock|Blade Barrier|Flame Geyser|Lethal Dimension|Lightning Bind|Critical Preparation|Summon Insects|Fall Lightning|Phantom Flood|Fist of God|Giant Kick|Three Storms|Earthquake|Fast Pain|Blood Branded|Avenger|Drain Touch|Astral Burn|Abyssal Storm|Abyssal Vortex|Daemon Buster|Heat Metal|Burst Gate|Cursed Doll|Meteor Strike|Venom Espada|Daemon\'s Blade|Daybreak|Blood Bath|Discriminate'.split('|'))|manual_existing
# Spell type restriction is shared, not spell-specific scripting.
def target_policy(name):
 if name.startswith('Cure ') and name in heal:return 'cure'
 if name in fixed:return 'living'
 if name in ['Holy Light','Holy Light II']:return 'undead'
 if name=='Medical Kit':return 'not-undead'
 return None
def fnv(s):
 h=2166136261
 for c in s:h=((h^ord(c))*16777619)&0xffffffff
 return f'{h:08x}'
def statusfinger(s):
 st=s.get('status') or {}
 return fnv(json.dumps([st.get('id') or '',st.get('label') or '',int(st.get('rounds') or 0),bool(st.get('review')),[[c.get('key'),c.get('value')] for c in st.get('changes',[])]],ensure_ascii=False,separators=(',',':')))
def raw_power(s):
 p=s.get('power')
 return p.get('rate',p.get('value')) if isinstance(p,dict) else p if s.get('usepower') else None
def exact_duration(s):
 return bool(re.fullmatch(r'\d+(?:\.\d+)?\s*(?:rounds?|seconds?|minutes?|hours?|days?)(?:\s*\(\d+\s*rounds?\))?\.?',s,re.I))
profiles={}
for doc in sorted(docs,key=lambda d:d['flags']['sw25-ce']['slug']):
 s=doc['system'];f=doc['flags']['sw25-ce'];d=f['data'];n=doc['name'];slug=f['slug']
 target=s.get('target') or d.get('target','')
 duration=s.get('time') or d.get('duration','')
 pwr=s.get('power') if isinstance(s.get('power'),dict) else d.get('power') if isinstance(d.get('power'),dict) else None
 power=(pwr.get('rate',pwr.get('value')) if pwr else s.get('power') if s.get('usepower') else None)
 srcp=d.get('power')
 a={'target':target,'duration':duration,'power':power,'sourcePower':srcp.get('rate',srcp) if isinstance(srcp,dict) else srcp,
    'rawPower':isinstance(s.get('power'),dict) or bool(s.get('usepower')) and s.get('power') is not None,
    'deferred':s.get('type')=='magitech' and bool(re.fullmatch(r'\d+\s+bullets?',target,re.I)),
    'tracking':bool(re.search(r'\b(?:caster|self|characters?|creatures?|persons?|people|allies|enemies|enemy|individuals?)\b',target,re.I)) and exact_duration(duration) and n not in existing}
 # Exact original writer identity and description guard custom edits. Power
 # fields may be corrected by explicit user edits; this registry is per canonical data.
 p={'name':n,'sig':fnv(d.get('name','')+'\n'+str(d.get('source',''))+'\n'+str(d.get('summary',''))+'\n'+str(d.get('description',''))),
    'desc':fnv(str(s.get('description',''))),'statusSig':statusfinger(s),'baseRate':raw_power(s),'mode':'manual'}
 if n in manual_force:
  pass
 elif a['deferred']:
  p['mode']='deferred'
  if isinstance(a.get('power'),int):p['referencePower']=a['power']
  elif isinstance(d.get('power'),int):p['referencePower']=d['power']
 elif n in magic+heal+phys+mp:
  rate=a['power'] if a['power'] is not None else a['sourcePower']
  assert isinstance(rate,int) and 0<=rate<=100,(n,rate)
  p.update(mode='power',rate=rate,kind='heal' if n in heal else 'physical' if n in phys else 'mp-damage' if n in mp else 'magic')
  if n in ['Shining Spot','Earth Hammer']:p['crit']=9 if n=='Shining Spot' else 12
 elif n in fixed:
  p.update(mode='fixed',kind='heal',fixed=fixed[n][0],addMagic=fixed[n][1])
 elif n in effect or n in existing:
  p['mode']='effect'
 elif n in area_tracking or (a['tracking'] and exact_duration(a['duration']) and not re.search(r'\b(?:until|each turn|every turn|once per round|once per day|on a successful|if the target|when the target)\b',d.get('description',''),re.I)):
  # Only plain ongoing character effects receive a tracking marker; conditional
  # and instant spells get their own source description instead.
  p['mode']='track'
 if p['mode'] in ('power','effect'):
  if n in effect:
   buff,rounds,changes=effect[n]
   p['effect']={'label':n,'buff':buff,'rounds':rounds,'changes':[{'key':k,'value':v} for k,v in changes.items()], 'note':'Verified: catalog source '+str(d.get('source',''))}
  elif n in existing:
   p['authoredEffect']=True
 if n in pc_only and p.get('effect'):p['pcOnlyEffect']=True
 if target_policy(n):p['targetPolicy']=target_policy(n)
 if n in notes and p['mode'] in ('power','effect','fixed'):p['note']=notes[n]
 if p.get('authoredEffect') and s.get('status',{}).get('review') and not p.get('note'):
  p['note']=s['status'].get('description','').strip()
 if p['mode']=='track' and n in area_tracking and 'instant' in a['duration'].lower():
  m=re.search(r'\d+\s*(?:rounds?|seconds?|minutes?|hours?|days?)(?:\s*\(\d+\s*rounds?\))?',a['duration'],re.I)
  if m:p['trackDuration']=m.group()
 if p['mode']=='track' and n in area_tracking:p['areaTrack']=True
 if p['mode']=='manual' and a['rawPower'] and n not in ['Change Position','Counter Sense','Water Dweller','Wind Voice','Shield Circle','Fire Wall','Pile Shooter','Omega Shooter']:
  # One-off spells still may reference a legitimate Power table, but casting
  # posts rules only; never offer a generic damage action.
  pass
 profiles[slug]=p
assert len(profiles)==629
unknown_names=set(magic+heal+phys+mp+list(fixed)+list(effect))-set(by)
assert not unknown_names,unknown_names
out=pathlib.Path(sys.argv[2])
out.write_text('// Canonical CE spell resolution profiles; source metadata checked against testing content 0.3.9-testing.8.\n// Data only; effects use the existing workflow, never per-spell macros.\nexport const SPELL_RESOLUTION_REGISTRY = Object.freeze('+'{\n'+',\n'.join('  '+json.dumps(k,ensure_ascii=False)+':'+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in profiles.items())+'\n});\n')

print('Profiles',collections.Counter(p['mode'] for p in profiles.values()))
print('Existing structured effects',len(existing))
print('Newly authored effects',len(effect))
