# Playtest 5: player feedback validation

Use **Sword World 2.5 (CE Testing)** in a separate test world, with the matching CE Testing content module. Never change the system ID of a live campaign. Back up the test world before updating.

## Character sheet
1. Open Edra Spellquill (Sorcerer/Sage 5). Confirm the Lv6/Lv11 racial cards are readable but cannot be activated. Confirm level-5 Human Change Fate is clearly marked.
2. Toggle Equipment Card and Favorites Card separately. Resize the sheet until only one is open and verify no overlap or clipped text. Check Play/Edit mode on Magic and Techniques tables: references, activation, expand, and favorites remain available in Play; item edit/delete only in Edit.
3. Check core roll controls, weapon selection, attack/evasion class selection, loot, death check and fumbles. No loot table is consulted by the loot roll. Confirm visible fumble XP is 50 per fumble.
4. Apply a temporary +1 Accuracy effect and a −2 Evasion effect. Look for the signed adjustments and source names both on the sheet and appropriate roll cards. Remove them; values should return to normal. Try a manual modifier and an absolute override.
5. Inspect the Skills, Magic and Techniques section headers and long ability names at normal and narrow widths.

## Casting and bardic performance
1. On Edra, Post Light should be reference-only. Cast Light should create an activation card, then an explicit casting button; no target Willpower roll. Note 1 MP and roll once.
2. Use an offensively resisted spell on two targets. Resolve casting, then individual target Willpower; equal total resists. Resolve damage once, with correct target-specific results.
3. On Piper, Targeting Sight is Minor, MP 2, no casting roll when used as Minor, and a +1 Accuracy effect on caster for one round. Major if selected uses the appropriate check. Confirm no effect is applied to a bystander.
4. On Liora, Morale has a Performance check and resistance by listeners. Result 13+ earns extra Uplifting Rhythm; natural 2 earns none. Ensure resources cannot be awarded repeatedly from the same card. Try a Finale with insufficient and adequate Rhythm.
5. Verify an intentional failed cast still spends required MP and cannot apply results; a plain reference never consumes resources.

## Power rolls and declarations
1. Select a weapon and confirm the displayed K rating, critical threshold and bonus match the Power Table breakdown.
2. Declare Aimed Attack I; the Accuracy check gains +1 and C threshold becomes one higher. Test an ordinary non-declared attack immediately afterward.
3. Test Dual Wielding with two valid one-handed weapons: two distinct attacks, −2 Accuracy on each absent applicable special rules. A single ordinary attack is not penalized merely because two weapons are equipped.
4. A critical chain should show the first roll, an explicit continuation for each critical, a running sum, and no damage application before the final roll. Test an initial double one and a later double one; only the initial natural 2 awards fumble XP, and the later one preserves previous accumulated damage.
5. Check the expanded modifier list against the character's equipped gear, active effects, manual adjustments and selected combat feat. An unknown/manual-only effect must not silently claim automation.

## Token Flip
1. Import a Testing Adventurer normally (allow Foundry to create a fresh ID); then place a fresh token and test all poses. No missing Actor warning. Repeat using Keep Document IDs.
2. Import a second copy under a different ID; faces must point to their own actor, not its first copy.
3. Confirm a deliberately different-actor transformation is not rewritten. If an existing token was orphaned by a previous broken flip, use the documented targeted recovery and verify no unrelated tokens changed.

## Content artwork
Review the matched testing compendium, then re-import a fresh test actor if you want the refreshed embedded item thumbnails. Existing owned items do not automatically acquire compendium changes. Check class/identity consistency, spells of different schools, feats and each technique group; verify art resolves with matching testing content enabled.

These checks are intended for actual Foundry runtime validation; repository unit tests and packaging checks cannot substitute for a player/GM session.
