/** Original brief summaries of Core Rulebook I pp.102–117; this is a reference aid,
 * not rule text or automated adjudication. Supplemental timing not verified is labeled. */
const ref=(icon,purpose,classes,timing,restrictions,source)=>({icon,purpose,classes,timing,restrictions,source});
export const CHECK_REFERENCE={
 "adv-climb":ref("mountain","Scale a wall, rope or cliff safely.","Adventurer + STR","1 minute","Distance, surface, gear and climbing aids modify the check.","CR I p.113"),
 "adv-strength":ref("dumbbell","Move, lift or force something using physical strength.","Adventurer + STR","1 round","GM sets difficulty for the attempted task.","CR I p.113"),
 "adv-jump":ref("person-running","Cross a gap or clear a high obstacle by jumping.","Adventurer + AGI","1 round","Height, distance, metal armor, approach and loading matter.","CR I p.112"),
 "adv-detect":ref("eye","Recognize an apparent identity, illusion or claim as false.","Adventurer + INT","1 round","Typically called by the GM, not a routine player search.","CR I pp.111–112"),
 "adv-swim":ref("person-swimming","Move through water safely.","Adventurer + AGI","1 minute / 1 round","Conditions and encumbrance may alter difficulty; consult movement rules.","CR II pp.40, 74"),
 conceal:ref("box-archive","Hide a clue, object or entrance and obscure traces.","Scout / Ranger","1 minute","Search or Notice can reveal the concealment.","CR I p.102"),
 "first-aid":ref("kit-medical","Try to revive an ally unconscious at nonpositive HP.","Ranger","10 minutes","Target's negative HP is a penalty; success restores 1 HP; failure can require Death Check.","CR I p.102"),
 "disable-device":ref("key","Open a lock or disable a trap.","Scout / Ranger","1 minute","Ranger: natural traps in nature only. Scout without tools has a −4 penalty.","CR I pp.102–103"),
 pickpocket:ref("hand","Take possessions unnoticed.","Scout","10 seconds","Opposed by the target's Danger Sense; failure exposes the attempt.","CR I p.103"),
 disguise:ref("mask","Change appearance to conceal or imitate an identity.","Scout","10 minutes","Disguising another character incurs −4.","CR I p.103"),
 "set-trap":ref("spider","Prepare a trap for someone to encounter.","Scout / Ranger","10 minutes","Ranger: natural materials and environment only. Scout without tools: −4.","CR I p.103"),
 tumble:ref("person-falling","Mitigate damage from a fall.","Scout / Ranger","Instant","Metal armor: −4. Damage mitigation cannot be negative.","CR I p.104"),
 hide:ref("user-secret","Conceal oneself and move quietly.","Scout / Ranger","1 minute","Metal armor: −4; without preparation: −2.","CR I p.104"),
 acrobatics:ref("person-walking","Keep balance over treacherous footing.","Scout / Ranger","1 minute","Metal armor: −4. Failure may result in a fall.","CR I pp.104–105"),
 climb:ref("person-hiking","Traverse a wall, rope or cliff using practiced agility.","Scout / Ranger","1 minute","Uses climbing conditions and distance adjustments.","CR I pp.105, 113"),
 follow:ref("shoe-prints","Trail another party without being spotted.","Scout / Ranger","10 minutes","Opposed by Danger Sense; metal armor: −4.","CR I p.105"),
 track:ref("paw","Interpret tracks and learn their age or direction.","Scout / Ranger","1 minute","GM determines whether useful tracks remain.","CR I p.106"),
 notice:ref("magnifying-glass","Spot an unusual detail without a deliberate search.","Scout / Ranger","Instant","Called by GM; Rangers only in natural settings.","CR I pp.106, 109"),
 listen:ref("ear-listen","Catch speech or distant sounds.","Scout / Ranger","10 seconds","A success can cover unchanged sound conditions.","CR I p.106"),
 "danger-sense":ref("triangle-exclamation","Recognize danger just before it strikes.","Scout / Ranger","Instant","GM calls this check when danger is imminent.","CR I pp.106, 109"),
 insight:ref("brain","Recall relevant knowledge about a subject.","Sage","Instant","Failure may mean ignorance or inability to recall.","CR I p.106"),
 search:ref("binoculars","Investigate for concealed objects, traps or doors.","Scout / Ranger","10 minutes","Ranger: natural environments only. Requires time to search.","CR I p.107"),
 cartography:ref("map","Record explored terrain or a floor plan.","Scout / Ranger / Sage","10 minutes","Ranger: map natural environments only.","CR I p.107"),
 meteorology:ref("cloud-sun","Forecast weather from signs in the environment.","Scout / Ranger","1 minute","Forecasts become harder over longer periods.","CR I p.107"),
 pathology:ref("virus","Identify an illness and assess its progression or treatment.","Ranger / Sage","10 minutes","Rare illnesses are harder to identify.","CR I p.107"),
 literature:ref("book-open","Locate relevant information within written sources.","Sage","10 minutes","Requires appropriate material or access to a collection.","CR I p.107"),
 engineering:ref("gear","Identify the civilization and approximate age of an object or structure.","Sage","10 minutes","A higher result may yield a more precise period.","CR I p.108"),
 appraise:ref("gem","Determine an object's value or properties.","Scout / Sage","10 minutes","Scout only determines price; instant appraisal is −4.","CR I p.108"),
 "monster-knowledge":ref("dragon","Identify an encountered monster.","Sage","Instant","See monster identification and weak-point rules.","CR I pp.108, 382"),
 herbology:ref("leaf","Recognize remedies or contamination by toxins.","Ranger / Sage","1 minute","Determine a countermeasure if the check identifies poison.","CR I pp.108–109"),
 "spot-trap":ref("eye-slash","Detect a trap immediately before activation.","Scout / Ranger","Instant","GM calls the check; Ranger only in nature.","CR I p.109"),
 evocation:ref("wand-magic-sparkles","Determine whether an evocation affects its target.","Alchemist","Instant","Apply the evocation action type and material-card rules.","CR III pp.83, 108; MA p.178"),
 weakness:ref("bullseye","Prevent enemies from discovering a mount’s weakness.","Rider","Instant","Used when an opponent tries to identify the mount’s weak point.","CR III pp.83, 85"),
 riding:ref("horse","Control the ridden mount.","Rider","1 minute","Apply mount-specific and Rider restrictions.","CR III pp.83, 85"),
 performance:ref("music","Perform spellsongs and finales using bardic power.","Bard","Instant","Apply the song or finale’s individual requirements.","CR II pp.40, 100")
};
export function checkReference(id,{homebrew=false}={}){
 return CHECK_REFERENCE[id]??ref("dice","Custom or class-specific check.","Consult class / GM","GM adjudicates","No verified rule reference in the system.",homebrew?"Homebrew":"System catalog; verify rule source");
}
