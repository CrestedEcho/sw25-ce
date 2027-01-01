# CHANGELOG

## CE.46 — Power Table hotfix

- Removed a leftover test override from Power 10 in the shipped Reference Data journal. Blank cells now correctly fall back to the verified bundled table (totals 3–12: 1, 1, 2, 3, 3, 4, 5, 5, 6, 7).
- Added a regression test checking all 101 packaged rows and all 1,010 value lookups. Intentional world journal overrides still take precedence.
- System-only update. The existing content compendium and character creator remain compatible. If a GM imported the old Reference Data into their world, clear or correct its Power 10 row separately; updates do not overwrite custom world journals.

## CE.45 — Player and GM workflow update

This full release brings the CE Testing 1–25 improvements into the stable system namespace. See the [complete feature and corrections reference](docs/CE45-FEATURES.md) for a category-by-category list and QA evidence.

- Redesigned responsive character, creature and NPC sheets, persistent vitals, readable active-effect indicators, quick combat actions, collapsible favorites, preserved journals, expandable items and techniques, and source-cited check explanations.
- Power Table search and chat references, staged critical rolls, fumbles, recorded modifiers, reusable recovery and dynamic recipient selection, native casting and resistance controls, and concise resolution instructions.
- Reviewed 629 spell records: shared numerical and duration tracking workflows, explicit manual adjudication of special cases, and deferred ammunition. Existing unmodified compendium copies use the new profiles without reimport.
- Improved technique cards, feat ledger (automatic, learned, race and class bonus), declared feats, Fairy Tamer contracts, deity-linked Priest spells, native Birth & Backgrounds, configurable class companion panels and summon ownership checks.
- Modular NPC/monster actions, loot/inventory links, independent reward XP, optional homebrew checks, fixed/rolled initiative selection, and Token Flip self-reference repair.
- Supports Custom Status Rings where enabled, and continues to use existing rest/sleep, equipment, and shared character-rules workflows.

Update order: stable system CE.45, CE Compendium 0.4.0, Character Creator 0.3.0. Back up your complete world and installed packages before updating. No system-ID conversion is needed for stable worlds. Old chat messages keep their original workflows; create fresh chat cards for new behavior. See [upgrade notes](docs/CE45-UPGRADE.md) for migration and limitations.

## CE Testing 16 (testing channel only)

- Fairy Contract summary now reflows with a bounded renewal button; narrow sheets stack the summary and action. Spell rows keep the favorite star and one free Post control in their action column. Unavailable spells explicitly show their eligibility reason; eligible spells show Cast, and GMs see a clearly labeled per-cast override instead of Review. No changes to contract, equipment, or casting rules.
- Audited all nine technique section types: repeat rendering cannot duplicate Use/Post/expand controls; favorites move into Actions regardless of render order. Resource counters, class reset controls and companion buttons resist Foundry’s default full-width button styling.

## CE Testing 15 (testing channel only)

- Shortened spell chat cards and moved casting results into a linked, actionable message. Optional resistance can be declined without a roll; automatic activation uses plain no-check text. Removing and correcting a target effect keeps its original casting/resistance rolls and cannot extend the effect duration or repeat damage.
- Recovery items have compact readable descriptions, a Power Table reference and one recipient-aware healing/restoration workflow; a consumed last item retains its roll snapshot.
- Manual effects can target individual adventurer/skill checks and named packages with distinct scopes and transparent roll breakdowns.
- Combat feat ledger separates adventurer learning slots, the class-specific Battle Dancer bonus, automatic grants and racial abilities, with upcoming unlocks, an audit and repair controls. Declare is separate from reference Post and respects feat eligibility, action scope, limits and duration. Conditional feats without verified automatic mechanics remain manually adjudicated.
- Class and item sheets scroll within their window rather than over the header; positive and negative ability bonus pills have high contrast in both themes.
- Summoning Arts uses class artwork styling; companion linking remains available in Edit mode. Only eligible owned world NPCs/monsters can be linked, and permissions are checked again before placement.
- Native Birth & Background items are compatible with the new testing compendium: apply matching birth stats, starting class choices and total XP to a new character; existing characters and legacy references record a background only after confirmation.
- Fairy Tamer daily contract tracker has legal three/four/six-element patterns, rank caps, verified gem grade and holder capacity, readable element tooltips, manual sunrise renewal and pre-payment eligibility. Existing spells remain visible for free reference. To test higher-rank focused contracts, add a matching typed spell from the compendium (Iris rank 6; Sylva ranks 11–13).
- Use matching CE Testing Compendium 0.3.9-testing.8 and Character Creator 0.2.0-testing.2. The latter consumes the native background catalog and preserves character-creation XP accounting. Legacy source Warlock has no native class, so it remains reference-only. Live Foundry multiplayer QC is still required; stable and campaign worlds are untouched.

## CE Testing 14 (testing channel only)

- Resolve canonical deity rank and labels from the matching optional CE Gods compendium, without silently importing regional or legacy reference gods into Priest choices.
- Outside-influence spellcasting supports explicit rank selection or a manual homebrew MP surcharge (including zero); unresolved ranks never silently waive the cost.

## CE Testing 13 (testing channel only)

- Skills & Checks now have distinct pictograms and concise source-cited expandable references. NPCs and monsters have an optional homebrew checks tab with manual category bonuses, per-check toggles, individual adjustments, custom checks, and fixed or dice results.
- Reworked player expanded rows and creature tabs for independent scrolling, stable controls, readable headers, and responsive text and chat layouts.
- Loot & Rewards now shows labeled results, item thumbnails and names, unit value and quantity. Drop a source item onto an existing result, preserve its range, optionally copy the item to inventory, and leave unknown prices blank.
- GM-controlled per-encounter NPC initiative option: fixed (default) or optional rolled formula. PC initiative is unchanged.
- Corrected NPC Power 0 casting, staged target resistance, visible selected results without private monster formulas, and consumable roll presentation. Owner-controlled creatures retain access.
- Verified all 101 Power Table rows against the Core III appendix: Power 96 on roll 10 corrected from 24 to 23. Additional verified spell modifiers and Stun's next Evasion failure; unusual contexts remain manual.
- Testing world runtime validation is still recommended; live installation is untouched.

## CE Testing 7 (testing channel only)

- Redesigned NPC and monster sheets around persistent vital tracks, per-section attack/defense cards and compact, distinct Actions, Magic, Loot & Inventory, Effects, Person/Ecology, and Notes tabs. Edit mode keeps structural controls separate from encounter play.
- Compendium-backed loot, spells, feats and ability libraries: browse/search, drag/drop, editable loot ranges and quantities, and linked GM-only loot outcomes without transferring items. Existing data is retained; feats and unsupported statblock abilities explicitly remain manual references.
- Existing magic profiles discover installed world/module spell packs; native owned spells retain their cast flow and reference-only Post button.
- Supported spell-derived numeric modifiers properly affect selected stat-block sections; expired, disabled, suppressed, and locked values are respected.
- See [stat-block modular libraries](docs/STATBLOCK-MODULAR-LIBRARIES.md) for current automation boundaries and live QA.

## CE Testing 5 (testing channel only)

- Persistent quick combat checks, weapon/class selectors, fumble XP, active-effect badges and independent collapsible Favorites Card; clearer contrast, wrapping and signed effect/modifier indicators.
- Consistent compact spell and technique rows, explicit timing/check/resistance labels and Edit-only management; level-locked feats and racial abilities remain visible but inactive.
- Separate Post → Roll Casting/Performance → target resistance → Power roll → Apply Results. Individual target Power rolls by default, with optional shared GM spell roll; resource use is not repeated.
- Interactive critical continuation, escalating feedback and named calculation breakdowns. Verified Aimed Attack, Lethal Strike, Dual Wielding and one-use Critical Ray; legacy special/shift-click routes remain compatible.
- Human Change Fate daily tracker explicitly identifies manual dice inversion. Token Flip repairs self-pose actor IDs on import, while preserving intentional transformations.
- See [playtest acceptance checklist](docs/PLAYTEST-5-CHECKLIST.md), [casting details](docs/TESTING5-CASTING.md), [Power chains](docs/PLAYTEST-POWER-CHAINS.md), and [Token Flip repair](docs/TOKEN-FLIP-IMPORT-REPAIR.md) for rules details and runtime limitations.

## CE.44 candidate (QA, not a release)

- Unified Post → Resolve → Apply class technique cards with themed class resource displays, manual resource/expiry controls, optional native Status Effects Rings styling and existing recovery integration.
- Canonical fallback metadata for 308 technique documents; verified numeric, rank, Qi and Finale outcomes; explicit manual adjudication for complex contextual and section-specific effects.
- Correct shared major Essence Weaving check/HP roll and audience-safe technique cards.
- Canonical/searchable language picker with custom names and independent read/speak proficiency.
- Plain Combat-tab Roll Loot: 2d6 + prepared modifier, no table lookup or inventory changes.
- Native ordinary item/spell effect copying retains author flags and fresh durations, prevents accidental same-source stacking, and carries/ends timed effects through combat and sleep.
- See `docs/TECHNIQUES-ENGINE-QA.md` for private v14 tests and candidate limits.


sw25-ce (Crested Echo Edition) is a fork of [sw25-fvtt](https://github.com/jeannjeann/sw25-fvtt) by Jean.N. Versions 2.4.1 and
older are the original system's history, kept as it was written. The 3.0.0-ce.* entries are sw25-ce's changes.
Builds ce.10 to ce.18 were **test pre-releases** (`-test` tags on GitHub). **ce.19 is the first full release.**
All builds are framework only, and no rulebook content packs are included.

## 3.0.0-ce.37-release (2026-12-01)

- Fix: on the character sheet's Skill Checks list, narrowing the window cut the check name down to "Fir…" while the class dropdown kept its full width. The name now always shows in full, and the class dropdown shrinks first (down to about 80px, with its text cut inside the box). When the window is too narrow for two columns, the list switches to one column, and below that the time column is hidden.

## 3.0.0-ce.36-release (2026-12-01)

- **Class sheet: "Skill checks" picker.** On a class item's Details tab, tick **Grants skill checks** (edit mode) and pick one or more skill packs (Technique, Movement, Observation, Knowledge) from the dropdown; each pack lists its checks as tickboxes, and a new pack starts with every check ticked. Use "remove" to drop a pack and "+ add another skill pack" for more. The character sheet's Skill Checks rows turn green for that class on their own, so homebrew classes no longer need a macro. Core classes show what they already grant, and the first edit copies that list. Combat entries (accuracy, evasion), Initiative and other entries the picker does not manage are kept as they are. When the sheet is not editable it shows a one-line "Grants: ..." list instead. The picker saves to the same `classSkills` data the sheet already reads, as `{package, checks:[...]}`.
- **Feat sheet: "Non-combat feat" checkbox** (edit mode). Ticking it puts the feat in the Non-Combat Feats box on the character sheet, so homebrew feats no longer need a macro. It is saved on the feat and takes priority over a compendium feat's built-in mark, so unticking works on those too.

## 3.0.0-ce.32-release (2026-11-30)

- New system background and setup image: an original sw25-ce fantasy landscape by the Game Artist, replacing the old letters image.

## 3.0.0-ce.31-release (2026-11-30)
- Fix: growth roll buttons did nothing (and several player-to-GM buttons silently failed). The code still used the original system's socket channel and flag scope (`sw25`), which Foundry never delivers or accepts for `sw25-ce`. All player-to-GM requests (growth, apply HP/MP, cancel HP/MP cost, apply effects, apply damage/status to tokens you don't own, Monster Knowledge weakness reveal, loot card update) now use `system.sw25-ce`, and the GM's own growth click is applied directly. **New growth card:** the two dice with the ability each one means, one button per ability with the before → after value and bonus (green ▲ when the bonus goes up), one button on doubles, no misleading 2d6 total. Only the character's owners and the GM can pick (other players see the buttons greyed out, and the GM re-checks it). Once picked, the card locks, ticks the chosen ability and says what was raised. Old growth cards from earlier versions still work.
- Hide the old Bookmarks-bar scroll arrows that floated in the middle of the character sheet (still in the markup, just hidden).
- Fix: editing any field on a character sheet made the sheet jump back to the top. The sheet now keeps the scroll position of the main sheet, the tab content and the Equipment Card column across re-renders (the old restore code looked for markers no template had).
- **Side-based combat tracker.** Foundry's own combat tracker, arrows and turn order stay in charge (the turn marker ring and highlight modules keep working); sw25-ce sorts it by side. Party (player-owned or friendly tokens) and Enemies (hostile and neutral tokens) each get a header with an Acting / Waiting badge and a done count, with a gold VS divider between them. The side that won initiative stays on top for the whole combat.
- Inside a side any order is allowed: drag rows to reorder them (GM, or players for their own characters), or press the play button on one of your characters to take the turn now. Players' requests go through the active GM. Characters who have acted are ticked and struck through for the round, and the next one shows a NEXT tag. End Turn finishes the acting side first, then goes to the other side; the round only goes up once both sides are done. Going back a turn reopens that character.
- **ROUND N banner** at the top of the tracker, with the combat type (Simplified, Standard or Advanced). The type is a label only (no map or position tracking); the GM can change it per encounter, and a world setting sets the default.
- **Initiative lock.** The GM's Roll Initiative button rolls for each Party character whose Initiative check uses a class (characters that already rolled from their sheet are not rolled again), and compares the rolls with the highest enemy Initiative. Any roll that equals or beats it puts the Party first; a double 6 is just 12 and a double 1 always fails. The winning side is locked for the whole combat (lock line "Party acts first every round."). The GM can swap or unlock it. A short chat line shows the result.
- **Start-of-combat notice.** When the GM starts combat (never on later rounds), one "Combat begins!" card goes to everyone. It shows the scene and combat type, the Preparation phase (GM's side declares first, then the players), Monster Knowledge, Initiative, and Placement with the Frontline minimum for each side, plus the optional second preparation note. Each player can tick "Don't show this notice again (just for me)" (client setting), and the GM can turn the notice off for everyone (world setting).
- Framework only; no rulebook content is included.

## 3.0.0-ce.30-release (2026-11-30)
- Fix: current HP/MP could not go above the max from before race/feat rules and the HP/MP override (e.g. a Fluorite at 55 max MP stuck at 40 current). Current is now capped only after rules and overrides are applied.
- Overrides panel: typing a Manual value now ticks Lock automatically (before, a Manual number with Lock off was silently ignored).

## 3.0.0-ce.29-release (2026-11-30)
- **Current HP/MP follow max.** When max HP or MP goes up (sheet modifier, Active Effect, feat or item rule, level-up), current goes up by the same amount; when max goes down, current is capped at the new max. Each change counts once (the last max is stored on the character). The first time a character is loaded after the update, its max is only recorded and current is not touched.
- **Loot rolls include feat and item rules.** New rule key `loot.bonus` (feats, items, class rules) is added to the loot roll on top of the sheet's Loot modifier and Active Effects.
- **New player characters start with token vision on** (sight range 0, so they see lit areas). Existing characters and placed tokens are not changed; darkvision by race comes later.
- Warleader labels: the sheet section and item type now read **Tactics** (was "Strategem"); the Drum subtype is spelled "Stratagem"; "Tacics Setting" typo fixed.
- Framework only; no rulebook content is included.

## 3.0.0-ce.28-release (2026-11-23)
- Fix: player character tokens were not linked to their character. A character created inside a folder, copied from a compendium or duplicated kept Foundry's default of an unlinked token, so changes made on the placed token (HP, MP, items, effects) stayed on that token and never reached the character sheet. The creation hook read the new actor's token settings, which always contain every field, instead of what the creator actually passed. Player characters are now always linked; NPCs and monsters keep a value passed by a compendium or duplicate and otherwise default to linked (NPC) or unlinked (monster).
- One-time fix on world load (active GM): every player character whose token is unlinked gets **Link Actor Data** switched on, and the GM gets a whispered list of the characters fixed. Tokens already placed on scenes are **not** changed, so nothing a player edited on them is lost; the message lists them so their changes can be copied onto the sheet before the token is deleted and the character dragged back in.
- Framework only; no rulebook content is included.

## 3.0.0-ce.27-release (2026-11-20)
- **Soulscars** counter next to HP/MP with + / − (it is the existing Impurity value, so existing characters keep their count).
- **Sleep 3h / Sleep 6h** buttons: ask whether the character is fed, sheltered and has bedding. No: a chat card says there was no recovery. Yes: 3h gives HP +10% of max (rounded up) and MP +half of max; 6h gives HP +20% of max (rounded up) and full MP; never above max. The chat card shows the gains with before → after and notes that more than 6 hours a day gives nothing extra.
- **Adventurer Rolls** card on the Classes tab: Climb, Strength, Jump, Detect and Swim (1 minute or combat 1 round), each Adventurer level + ability bonus. Jump and Swim no longer appear in the class list.
- **Class checks**: a time column on every check, greyed rows when no class is chosen (flat 2d6), and a tree marker on natural-environment-only checks.
- **1H/2H stance switch** on weapons that have a second grip (new optional "Second grip" fields on the weapon sheet). Accuracy, power and the attack card follow the selected grip.
- **"Why" notes** next to each combat modifier, shown in the attack / evasion card breakdown.
- **Feats**: one Feats panel on the Classes tab (chosen slots, automatic, racial, non-combat, full list); the Combat tab has a quick-use row of feat buttons.
- **Background** text block under Biography.
- **Session Notes tab**, saved on the character: New Session (auto number, date, campaign, title, optional arc; double clicks can't duplicate), newest-first list grouped by arc with collapsible arcs, 20 per page and search, a pop-up to read / edit notes and loot, a persistent To-Do list (records the session a task was done in; hide / clear completed) and Misc notes (add to the active session or start a new one; text stays until cleared), and Export to Journal or a .txt download for one session, an arc or everything. Pasted images are removed so characters stay small.
- New icons by the team Artist for Soulscars, Sleep 3h / 6h, the 1H / 2H stance switch and the natural-environment marker.
- New data defaults on existing characters; no migration. Framework only; no rulebook content is included.

## 3.0.0-ce.26-release (2026-11-04)
- Fix: the race biography partial is preloaded, so the Bio tab renders.

## 3.0.0-ce.25-release (2026-11-04)
- Fix: character sheet rendering and the Skill Checks template preload.

## 3.0.0-ce.24-release (2026-11-04)
- Fix: on a new character whose race values (Technique/Body/Mind) or A–F scores were still blank, class skill bases came out in the hundreds or thousands (for example 1502 instead of 3). The blank values were joined as text instead of added as numbers, e.g. after rolling A–F with the race dice buttons and dropping a class before typing the race values. Ability parts are now always added as numbers, with blanks counting as 0. Saving the sheet used to hide the problem. These values are only calculated, never stored, so existing characters need no migration.
- Framework only; no rulebook content is included.

## 3.0.0-ce.23-release (2026-11-04)
- **Character sheet layout**: the race portraits, appearance and description now sit at the top of the **Bio** tab (the description comes from the race item). The Combat tab keeps only the racial abilities, with a link to the Bio card. The belt moved between Weapons and Combat Feats, and the wallet moved to the top of **Inventory**.
- **Initiative button**: the Combat Checks panel is gone. A round Initiative button next to Fellow rolls 2d6 + bonus, posts a chat card with the formula and bonuses, and sets it on the combat tracker (it adds the character's token to the current combat if needed). Nothing is rolled automatically.
- **Skill Checks on the Classes tab**: every package check (Technique, Movement, Observation, Knowledge and others) has a class dropdown listing all of the character's classes plus Adventurer level and none, with no restrictions, so homebrew classes and missing compendium data still work. The value is 2d6 + class level + ability modifier. The row turns green when the chosen class grants that check. Click the die to roll; the chat card shows which class was used, whether it grants the check, and the full calculation. Limits are shown as notes only. The redundant Race Abilities panel on the Classes tab was removed.
- **Custom check modifiers**: a player ± per check and a global ± for all checks. Rules can use `check.<id>.mod` and `check.all.mod` (for example a −4 metal-armour penalty on Tumble or Hide), and every applied modifier is listed in the chat formula. A class's own rule modifiers apply only when that class is chosen for the roll. Monster Knowledge rolls still reveal target weaknesses.
- Framework only; no rulebook content is included.

## 3.0.0-ce.21-test2 (2026-11-03) — test pre-release
- Fix: in ce.21-test no SW25 sheet was registered, so characters, monsters and items opened in Foundry's bare default sheet. The actor sheet's data builder awaited the race-card text without being async, a syntax error that stopped the whole system script from loading. It is now async.
- New regression test walks the system's module graph from `system.json`, syntax-checks every file and checks that every named import is exported.
- Otherwise the same as ce.21-test. Framework only; no rulebook content is included. Its manifest is pinned to this build.

## 3.0.0-ce.21-test (2026-11-03) — test pre-release
- Test pre-release of the character-creation work. Framework only; no rulebook content is included. Its manifest is pinned to this build, so it does not auto-update to later full releases (reinstall with the "latest" link for those).
- **Race item type**: the race sheet lists the A–F creation dice, starting languages and restricted classes (text only, never enforced), and links racial abilities and Lv6/Lv11 enhanced abilities. Dropping a race on a character sets the race name and dice formulas, adds the linked ability cards (enhanced ones stay inactive until that adventurer level) and replaces any previous race. Deleting the race removes them.
- **Players roll their own dice**: per-score and **Roll all A–F** buttons roll the creation dice, post the result to chat and fill the score. Nothing is rolled automatically.
- **Race Appearance section**: optional male and female example portraits (a placeholder shows when a file is missing) and a rich-text description of looks, on the race sheet and the character's race card.
- Dice HP/MP costs such as "1dHP" or "2d(9)HP" are never spent automatically by **Use**; the player rolls them.
- **Declare** and **Use** buttons on every active ability and feat-slot row (Use spends listed MP/HP and posts the card); roll links on slot, auto and racial rows; racial rows can be dragged and clicked to show.
- Rules editor on every item sheet that has rules (feats, race abilities, techniques, gear), not just classes.
- Feat rule bonuses apply only when the feat is slotted or auto-granted on a character (NPC feats unchanged).
- Per-level class picks: each level gets its own pick, plain-name options resolve to items, every pending pick is prompted, and pick counts show "one per level".
- Class defaults (evasion, weapon accuracy, initiative, monster knowledge) come from class data instead of hardcoded class names, so homebrew classes work.
- Magic tab: spell school aliases (Deep Magic/Wizard, Arcane/Bibliomancer, class names) and a catch-all **Other spells** section.
- Empty ability sections (techniques, spellsongs, stunts, …) stay visible when one of the character's classes grants picks of that kind.
- Race abilities can list HP/MP costs and a quantity so the Use button can spend them.

## 3.0.0-ce.20 (2026-10-31)
- Inventory stacking: an item dropped on a character sheet adds to the quantity of an owned item with the same name, type, price and material card instead of making a second copy. Only items, consumables and resources stack (weapons, armour and gear never do). Hold **Shift** while dropping to keep it separate.
- Monster loot: loot rows linked to a real Item get a 🧳 handle on the stat block, and the GM's **Roll Loot** chat card shows them as links. Drag either onto a character sheet to give the item.
- Stat-block skills: a resistance that only has a result (such as **Can't**) now shows on the stat block and skill card instead of being blank.

## 3.0.0-ce.19 (2026-10-28) — first full release
- First full (non-test) release of sw25-ce. It includes everything from ce.10 to ce.18 below.
- Installs from the "latest" manifest now update automatically: `https://github.com/CrestedEcho/sw25-ce/releases/latest/download/system.json`.
- Stat-block skills: the Declaration tooltip now says it is "declared as part of the attack or action it modifies" (it used to say "declared at turn start").
- English manual: the timing symbols now match the sheet (○ Constant, ► Major Action, ⏩ Minor Action, △ Combat Preparation, 🗨 Declaration). It also notes that spells don't show timing icons, since casting is normally a Major Action.

## 3.0.0-ce.18-test (2026-10-28)
- Gear is never auto-equipped when it lands on a character (drops, compendium, grants). Dropping it onto a slot still equips it.
- Accessory items now show as **"Equippable Gear"** ("Gear" for short). The manual is updated.
- Item sheets: label boxes are readable on both the parchment and dark themes.
- Magic tab: no more "Magic Power NaN", and resistance is shown in English words instead of raw keys.
- Magic tab: column headers line up with the spell rows, and imported spell ranges are shown.
- Magic tab: if a school's drop-down is left empty, it uses your casting class automatically ("Auto (Class)").
- The "Show All Spells" list now looks like the school sections and uses the same Cast button.
- Spells with Active Effects or an Item Macro get **Apply Effect** / **Macro** buttons next to Cast.
- Check cards: the target's token art no longer looks like the speaker.
- **Classes card**: a class × stat table with die buttons and breakdown tooltips.

## 3.0.0-ce.17-test (2026-10-28)
- Power rolls are built in, so the "Chat Commander" module is no longer needed: `/rp k10@9+3 Sword`, `/r p10 @9 +3`, `/gmr k20`, and the aliases /powerroll /powroll /powr /rollpower /rollpow /rpow /pow. The result is the new damage card with the Apply panel, posted as a roll message. Plain `/r 2d6` is unchanged.
- The bundled **unofficial community power table** (Power 0–100, `module/data/power-table.mjs`) is now the default for every power lookup. A filled row in the world's "Reference Power Table" journal still takes priority for that Power. A natural 2 is still an automatic failure with no damage.
- Spell MP costs are calculated and paid correctly.
- Monsters and NPCs get a **Magic** section and can cast spells from the stat block. Spells dropped on them go into Magic.
- The weapons list uses the new power roll.
- The **Sword Shards** boost works, NPCs included.
- Unique skill editor on the stat block.
- Monsters and NPCs no longer get default Resist/Attack items. Existing ones are left alone.
- Stat-block resist rolls. For multi-part monsters, the Evasion button asks which part dodges, and the Apply panel has a part picker (Defense, HP and healing go to that part).
- The round portrait shows the token art. Click it to change the token art.
- Rolls are real roll messages (dice sound, Dice So Nice!, roll mode).

## 3.0.0-ce.16-test (2026-10-28)
- **Attack card**: clicking a weapon's Accuracy posts one card with Accuracy, Evasion and Damage buttons. HIT / MISS shows once both rolls are in. A tie misses, and a natural 2 / 12 on a rolled check auto-fails / auto-succeeds.
- Monsters roll 2d6 + Standard Value (fixed value − 7). The stat block has an Attack card button for each part.
- Evasion: players roll with their assigned character, and the GM rolls with the selected token.
- Damage card: a big total, the power and critical rolls, the bonus (added once), and a source breakdown you can expand.
- **Apply panel**: Physical / Magic / Fixed, HP / MP, and ×−1 (heal) / ×0 / ×¼ / ×½ / ×1 / ×2 for each target. Defense only applies to physical damage, and halves round up after Defense. Applying to tokens you don't own needs a GM online.
- Token HUD conditions (tracking only).
- Shift-click Accuracy / Damage keeps the old rolls.

## 3.0.0-ce.15-test (2026-10-26)
- Combat feats: drag and drop works for feats and belt slots. The Activate checkbox puts the feat in a slot or takes it out. Combat feats show again in the Classes & Feats tab.
- Click an empty belt slot to pick a consumable, or an empty unlocked feat slot to pick a feat.
- New **Consumable** item type (potions, herbs, bandages, scrolls, ammo, mako stones), so they can go on the belt.
- Removed the old actor-list target dialog.

## 3.0.0-ce.14-test (2026-10-26)
- Damage table fix: weapon damage reads its Power table in one place and adds the bonus once.
- Clickable monster/NPC portrait, with the type icon as a corner badge.
- Monster/NPC sheet: Play/Edit lock, fixed and 2d6 dice buttons for every check, HP/MP damage and heal boxes, inventory, GM-only loot roll, and a Cast button for each spell.
- A consumable belt shared by PC, NPC and monster sheets.
- Friendly damage card with labelled rows (Dice / Table result / Bonus / Crits) and spelled-out buttons.
- A "Target:" row with token portraits on damage and attack cards.

## 3.0.0-ce.13-test (2026-10-25)
- Damage shown as "Power / Crit / Bonus" on the sheet tile, the weapon card and the power chat header.

## 3.0.0-ce.12-test (2026-10-25)
- Weapon power tables and crits, Apply damage/healing buttons, monster spellcasting and spell damage cards, and a Resisted button.
- Weakness reveal, a Dead / Mark Defeated fix, and "Recalc w/o Crit" on crit cards.
- Defaults for checks and initiative, and the round number on cards.

## 3.0.0-ce.11-test (2026-10-25)
- New styled NPC/Monster **stat-block sheet**, with HP/MP for each part.
- **Fellow card** for NPCs who join the party (1d action roll, MP bar).
- Hostile / Neutral toggle for monsters, which sets the token disposition.
- Cast button and MP deduction for NPC/monster magic skills.
- Clicking a class row opens the class item. The Combat and non-combat feats are split.

## 3.0.0-ce.10-test (2026-10-25)
- **Rules engine** for class items (`system.rules`), with class grants (by level, with choices), per-field overrides, and a rules/grants editor on the skill sheet.
- NPC/Monster stat-block data (`system.sb`).
- Developer tooling (pack JSON tools, a compendium builder for your own data). No content packs are shipped.

## 3.0.0-ce.9
- Fix (v14): `SW25Actor.prepareBaseData` / `prepareDerivedData` (and Item / ActiveEffect `prepareDerivedData`) now call `super`. Core v14 `Actor#prepareBaseData` initialises and resets the per-cycle ActiveEffect phase state; skipping it caused "Cannot set properties of undefined (setting 'initial')" on construction and "phase initial/final has already completed" on every re-preparation (updateSource, updates, drops).
- Dark-leather theme: readable light-parchment text for the Weapons table, the Money line and the Equipment Card / feat / belt labels.

## 3.0.0-ce.8
- Fix (v14): creating a character failed ("Cannot set properties of undefined (setting 'initial')", repeated "ActiveEffect application phase … has already completed"). Combat feat preparation called `item.update()` inside data preparation; the constant/declaration/main flags are now derived in memory only.
- Equipment Card / auto-feat sync hooks: skip our own writes, require persisted ids, and run serially per actor (no re-entrancy); new `createActor` hook slots gear that was created together with the actor.

## 3.0.0-ce.7
- Equipment Card panel docked to the left of the character sheet (header toggle, remembered per user; auto-hides on narrow windows): 13 equipment slots, drop validation, replace/unequip, two-handed weapons lock the Off Hand, kept in sync with item equip state; Other Accessories list; Defense/Evasion chips.
- Portrait on the card (cover-fit, top-anchored) with a pan/zoom/fit portrait editor (stored in `flags.sw25-ce.equipPortrait`).
- Combat tab reorganised: Money/Deposit/Debt, combat tiles, Weapons, Combat Feats slots (Lv1–15, unlocked by level) with Auto/Racial lists, Consumables Belt (world setting 4–10 slots, default 6; ticks, chat message on use, shift-click to restore). Old Equipped Gear panel removed.
- Labels renamed to the wiki's English terms (see ce7-renames.md); Defence→Defense, Armour→Armor.
- Framework hooks for future class compendiums: `system.rules` and `system.autoFeats` on class (skill) items, generic Minimum Strength warning. No class-specific modifiers are shipped.
- Item `uses` (value/max) field for consumables.
- Fix: `Number(x) ?? 0 + …` precedence bugs in magic power / cast calculations.
- One-time non-destructive migration of equipped gear and feats into the new slots.

## 2.4.1
- Korean support  by [CC8788](https://github.com/CC8788)

## 2.4.0
- ビブリオマンサー対応  by [keyslock](https://github.com/keyslock)  from [#50](https://github.com/jeannjeann/sw25-fvtt/pull/50)
- UXアップデート  by [keyslock](https://github.com/keyslock)  from [#50](https://github.com/jeannjeann/sw25-fvtt/pull/50)

## 2.3.2
- loot count bug fix & daemon cancel Mp add  by [keyslock](https://github.com/keyslock)  from [#49](https://github.com/jeannjeann/sw25-fvtt/pull/49)

## 2.3.1
- UXアップデート  by [keyslock](https://github.com/keyslock)  from [#48](https://github.com/jeannjeann/sw25-fvtt/pull/48)
- Bug fix  by [keyslock](https://github.com/keyslock)  from [#48](https://github.com/jeannjeann/sw25-fvtt/pull/48)

## 2.3.0
- UXアップデート  by [keyslock](https://github.com/keyslock)  from [#47](https://github.com/jeannjeann/sw25-fvtt/pull/47)

## 2.2.2
- bug fix

## 2.2.1
- English localize update  by [kuouvadis](https://github.com/kuouvadis)  from [#44](https://github.com/jeannjeann/sw25-fvtt/pull/44)
- bug fix  by [keyslock](https://github.com/keyslock)  from [#45](https://github.com/jeannjeann/sw25-fvtt/pull/45)

## 2.2.0
- UXアップデート  by [keyslock](https://github.com/keyslock)  from [#42](https://github.com/jeannjeann/sw25-fvtt/pull/42)
- 複数の機能追加  by [keyslock](https://github.com/keyslock)  from [#42](https://github.com/jeannjeann/sw25-fvtt/pull/42)
- 各アイテムデータ構造変更  by [keyslock](https://github.com/keyslock)  from [#42](https://github.com/jeannjeann/sw25-fvtt/pull/42)
- bug fix  by [keyslock](https://github.com/keyslock)  from [#42](https://github.com/jeannjeann/sw25-fvtt/pull/42)

**！注意！**  アイテムデータの変更が行われており、自動または手動でのデータ変換をできるようにしています。しかし、データ破損の可能性もあるため、ワールドデータや辞典データはバックアップを行ってから導入してください。

## 2.1.5
- bug fix

## 2.1.4
- bug fix

## 2.1.3
- bug fix

## 2.1.2
- bug fix

## 2.1.1
- bug fix  by [keyslock](https://github.com/keyslock)  from [#40](https://github.com/jeannjeann/sw25-fvtt/pull/40)

## 2.1.0
- v13一部対応  by [Ryotai](https://github.com/ryotai-trpg)  from [#38](https://github.com/jeannjeann/sw25-fvtt/pull/38)
- bug fix

## 2.0.0  Rquire Foundry VTT ver.12 or newer
- v12互換性向上  by [Ryotai](https://github.com/ryotai-trpg)  from [#35](https://github.com/jeannjeann/sw25-fvtt/pull/35)
- v11非互換
- bug fix

## 1.4.1
- UX修正  by [keyslock](https://github.com/keyslock)  from [#37](https://github.com/jeannjeann/sw25-fvtt/pull/37)
- bug fix  by [keyslock](https://github.com/keyslock)  from [#37](https://github.com/jeannjeann/sw25-fvtt/pull/37)
- bug fix

## 1.4.0
- 複数のUX修正  by [keyslock](https://github.com/keyslock)  from [#34](https://github.com/jeannjeann/sw25-fvtt/pull/34)
- 複数のアイテムの仕様変更  by [keyslock](https://github.com/keyslock)  from [#34](https://github.com/jeannjeann/sw25-fvtt/pull/34)
- bug fix  by [keyslock](https://github.com/keyslock)  from [#34](https://github.com/jeannjeann/sw25-fvtt/pull/34)

## 1.3.0
- 複数のUX修正  by [keyslock](https://github.com/keyslock)  from [#33](https://github.com/jeannjeann/sw25-fvtt/pull/33)

## 1.2.1
- ローカライズ修正  by [Ryotai](https://github.com/ryotai-trpg)

## 1.2.0
- アイテムのデフォルトアイコンを設定  by [Ryotai](https://github.com/ryotai-trpg)
- MP消費のキャンセル機能追加  by [keyslock](https://github.com/keyslock)
- 適用時のチャット表示変更  by [keyslock](https://github.com/keyslock)
- 「種族特徴」アイテムに詳細を追加  by [keyslock](https://github.com/keyslock)
- HPとMPが上限を越えないように修正  by [keyslock](https://github.com/keyslock)
- 魔物アクターの召還魔神化に対応  by [keyslock](https://github.com/keyslock)
- ターゲット未選択時のダイアログ表示機能を追加  by [keyslock](https://github.com/keyslock)
- ロール結果およびバフを適用後にターゲットを解除するよう挙動を変更
- 同梱マニュアルを削除してリンク先を参照するよう変更
- 同梱サンプルとマクロを削除
- bug and UX fix  by [keyslock](https://github.com/keyslock)
- bug fix  by [Ryotai](https://github.com/ryotai-trpg)
- bug fix

## 1.1.0
- フェロー、魔神行動表に対応
- NPC設定項目追加
- UX fix
- bug fix  by [keyslock](https://github.com/keyslock)
- bug fix

## 1.0.0
- 魔装、蛮族特殊能力、奈落魔法、操気に対応
- UX Fix by [Airamhh](https://github.com/Airamhh)
- bug fix
- β表記を削除

## 0.13.0
- 複数のターゲットへの適用機能を追加
- bug fix

## 0.12.2
- UI fix by [Airamhh](https://github.com/Airamhh)
- bug fix

## 0.12.1
- bug fix

## 0.12.0
- 武器の矢弾消費機能を追加  by [Airamhh](https://github.com/Airamhh)
- bug fix

## 0.11.1
- bug fix

## 0.11.0
- リソースの上限と下限の設定を追加
- NPCに言語の項目を追加
- Polyglotモジュールに対応
- bug fix

## 0.10.6
- bug fix

## 0.10.5
- 適用ボタンのカスタム機能を追加  by [Airamhh](https://github.com/Airamhh)
- bug fix

## 0.10.4
- 判定結果の微調整機能と適用あり時の半減機能を追加  by [keyslock](https://github.com/keyslock)
- バフ・デバフ「魔法行使」「魔法威力」に「すべて」を追加
- bug fix

## 0.10.3
- 魔法リストの折りたたみ機能を追加
- 魔物能力の威力ロールに魔力バフが影響するよう修正
- 能力値バフが命中とダメージに反映されない問題を修正
- bug fix

## 0.10.2
- バフ・デバフ「魔法行使」と「魔法威力」を追加
- バフ・デバフ「特技等」を追加し、「呪歌・終律 / 演奏」「呪歌・終律 / 威力」「賦術」を追加
- 成長ロール機能を調整  by [keyslock](https://github.com/keyslock)
- bug fix

## 0.10.1
- 半減後修正の計算ロジック変更
- バフ・デバフ「戦闘関連」に「武器半減後修正」「魔法半減後修正」を追加
- 技能による判定アイテムのグループ化を追加
- ゆとシートインポートマクロを削除
- update English manual by [kuouvadis](https://github.com/kuouvadis)
- bug fix

## 0.10.0
- ロール要求機能を追加
- 威力ロール結果の微調整機能を追加
- 成長ロール機能を追加  by [keyslock](https://github.com/keyslock)
- バフ参照元を修正  by [keyslock](https://github.com/keyslock)
- マニュアルアップデート
- UI fix
- bug fix

## 0.9.2
- 戦利品ロールに対応
- バフ・デバフの「判定」カテゴリに「戦利品」を追加
- 汎用の「その他の特技」アイテムを追加
- ゆとシートIIインポートマクロ更新  by [keyslock](https://github.com/keyslock)
- マニュアルアップデート
- bug fix

## 0.9.1
- バフ・デバフ「MP軽減」に「すべて」を追加（練技アイテムのMP消費再設定が必要）
- ゆとシートIIインポートマクロ更新  by [keyslock](https://github.com/keyslock)
- マニュアルアップデート
- update English manual by [kuouvadis](https://github.com/kuouvadis)
- bug fix

## 0.9.0
- 薬草、ポーション、修理具における判定と威力ロールの技能、能力値のデフォルト値を設定
- MP消費機能を追加
- バフ・デバフに「MP軽減」を追加（魔法アイテムのMP消費再設定が必要）
- 魔法の属性に「精神効果、毒」を追加
- ゆとシートIIインポートマクロ更新  by [keyslock](https://github.com/keyslock)
  - 複数部位魔物対応
  - 魔物特殊能力対応（β版）
- マニュアルアップデート
- bug fix

## 0.8.1
- Token Action HUDサポート
- バフ・デバフ参照元表示修正
- Add English sample
- bug fix

## 0.8.0
- v12サポート（α版、警告残存）
- Minor bug fix

## 0.7.5
- bug fix (Monster sheet, NPC sheet, Monster effect)

## 0.7.4
- UI fix by [HikariNoTsurugi](https://github.com/HikariNoTsurugi)
- UI minor fix
- bug fix

## 0.7.3
- UI fix by [HikariNoTsurugi](https://github.com/HikariNoTsurugi)

## 0.7.2
- ゆとシートIIインポートマクロ更新
- 武器カテゴリに投擲追加
- 武器と魔法における判定と威力ロールの技能、能力値のデフォルト値を設定
- マニュアルアップデート
- UI fix
- bug fix


## 0.7.1
- バフ・デバフ属性キーに魔法C値修正を追加
- 装備品の装備チェックとバフ・デバフの連動機能追加
- 威力ロール後の操作ボタンにクリティカル有効な半減ボタンを追加
- 威力ロールのクリレイパラメーターにオプション追加（運命変転に対応）
- キャラクターのイニシアチブロールを設定
- ゆとシートIIインポートマクロの機能更新
- マニュアルアップデート
- update English localization by [kuouvadis](https://github.com/kuouvadis)
- update English manual by [kuouvadis](https://github.com/kuouvadis)
- UI fix
- bug fix

## 0.7.0
- UIを一部変更
- ゲーム設定を新設（バフ・デバフ用の設定項目を追加）
- バフ・デバフの属性キーを拡張
- 魔物へのバフ・デバフの適用項目を拡大
- 一部バフの挙動変更（バフ・デバフ属性キーの再設定が必要な項目あり）
- マニュアルアップデート
- bug fix

## 0.6.7
- マニュアルアップデート
- update English localization by [kuouvadis](https://github.com/kuouvadis)
- update English manual by [kuouvadis](https://github.com/kuouvadis)
- bug fix

## 0.6.6
- 威力ロール用チャットコマンドを追加（要「Chat Commander」モジュール）
- マニュアルアップデート

## 0.6.5
- PC作成時にデフォルトの判定アイテムを追加
- 魔物作成時にデフォルトの魔物能力を追加
- コマ設定の初期値を調整
- マニュアルアップデート

## 0.6.4
- ロール結果適用に確定ダメージボタンを追加
- bug fix（魔法データ処理）

## 0.6.3
- バフ・デバフにおいて各能力値のボーナスだけを変化させる属性キーを追加
- 魔物へのバフ・デバフにおいて、一部の属性キー（最大HP、最大MP、防護点、魔法防御、ダメージ軽減）が適用可能に変更
- UI改良（魔物能力一覧に修正値入力欄追加）
- マニュアルアップデート
- bug fix

## 0.6.2
- bug fix（他キャラクターへのロール結果適用とバフ適用のバグフィックス）

## 0.6.1
- update English localization by [kuouvadis](https://github.com/kuouvadis)
- update English manual by [kuouvadis](https://github.com/kuouvadis)

## 0.6.0
- バフ・デバフ機能実装
- マニュアルアップデート
- bug fix（威力ロール計算ロジック他）
- beta version

## 0.5.2
- ゆとシートIIから一部データをインポートするマクロを同梱
- マニュアルアップデート

## 0.5.1
- English localization by [kuouvadis](https://github.com/kuouvadis)
- add English manual by [kuouvadis](https://github.com/kuouvadis)

## 0.5.0
- 汎用威力表に対応
- 威力ロールでの首切り刀対応
- マニュアルアップデート

## 0.4.0
- ロール結果をターゲットアクターに適用する機能を追加
- マニュアルアップデート
- bug fix

## 0.3.0
- キャラクターシートの一覧で、技能、判定、リソース、言語を除くアイテムの名前クリックで説明展開
- キャラクターシートの一覧に編集、削除ボタンがないリストで、説明展開時に各ボタンを表示
- 各アイテムでのアイコンクリック時の選択肢に「すべて」を追加
- 「すべて」選択時に説明と有効にしているロールを行うボタンを表示
- 威力ロール結果のチャット表示部分に「半減」「Cなし」ボタンを追加
- マニュアルアップデート

## 0.2.0
- 限定的権限での表示内容を調整
- 魔物の防護点項目を独立
- サンプルデータの不具合修正
- マニュアルアップデート

## 0.1.0
- first release, alpha version