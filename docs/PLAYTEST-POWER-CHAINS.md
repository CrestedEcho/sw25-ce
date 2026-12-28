# Playtest Power chains and declared attacks

Testing-only changes; no live campaign data migrations.

## Interaction

Use the normal Accuracy / Damage cards from a character's equipped weapon, or roll a native `/rp` command. The first damage step uses exactly two dice. If it meets the effective critical threshold, the card shows an explicit **Roll again** button, running table damage and a distinct critical counter. Each press posts only its own actual dice roll (the original card is updated to show the complete chain). Apply is hidden until the chain ends. A natural double one on the first roll is a failed damage roll, zero including flat bonuses, with a +50 XP cue; a natural double one on a later critical reroll stops the chain without erasing the previous table results or granting XP. Flat damage is added once. The first-only Critical Ray, Lethal Technique dice modifiers, modified Power rates, and per-step table sources are exposed. The old eager `powerRoll` export remains for shift-click/legacy macros and older item-specific power cards.

A damage card records its chain in the message and checks the expected next step. The local in-flight guard and persisted message step prevent duplicate presses and stale rendered buttons on one client. Once the damage is applied, the Apply panel is removed; other-user target application still uses the existing GM socket, and is displayed as submitted rather than an acknowledged remote write. Foundry document updates are not a distributed transaction across browser tabs; GM should review target HP if an apply fails mid-operation. Existing macros/cards retain their original behavior.

## Attack rules

- Core I p.257: Aimed Attack I, when declared, adds +1 to Accuracy and +1 to the critical threshold for the selected attack. The legacy class/feat aggregate now checks declarations rather than applying a declaration-specific crit modifier passively. The normal critical threshold floor is 8, and 13+ prevents criticals.
- Core I p.259: Lethal Strike I, when declared on melee attacks, adds +1 to the 3–11 dice total for the initial and critical follow-up rolls. Natural 2/12 remain natural. The existing risk remains until next turn. If several hit targets can be determined from the card's Evasion results, roll a random target before damage; other targets need their own ordinary damage roll.
- Core I pp.251–254: Dual Wielding is optional, distinct 1H (not 1H#) weapons in both hand slots, each minimum STR <=20. Choose it before Accuracy, with one targeted opponent. Each attack has a separate Accuracy/damage card, −2 Accuracy only. Dual Technique removes the penalty; Twin Strike allows selecting another target on the second attack. Finish the first before posting the second (cancel by not posting it). Cover and other special redirections remain GM adjudication.
- Magus Arts, Critical Ray: first physical damage roll only, not a critical follow-up. Re-read current physical weapon's Critical Ray adjustment when damage starts, and consume only tagged technique-created Critical Ray active effects after the first step; native manually configured fields are not cleared automatically. Guns and explicit magic-only weapon effects skip Critical Ray. Existing stat-block fixed-damage Critical Ray remains manual.
- The Power chain stores its resolved table rows, per-roll adjustments and source labels, while maintaining a separate first-roll-only total for resisted spells. Native additive effect names are shown only when their sums agree with actual prepared values; otherwise display an honest aggregate. Structured class/feat rule steps and manual overrides report their names and deltas.

## Verification and remaining limits

`tests/interactive-power-chain.test.mjs` drives the real attack-card render listeners with mocked Foundry messages/dice: three criticals, explicit next presses, duplicate/stale presses, final total, and one protected local HP apply. Pure tests cover initial/later fumbles, modified Power, first-only Ray, half rounding, declaration gating and Dual Wielding conditions. This is offline test coverage, not a running Foundry multiplayer verification. Special item/consumable/macro and GM-created legacy cards that still call the compatibility eager API are unchanged; spell and technique interactive routes are a separate integration.

### Manual Power Table reference and quick roll

- Open any Power Table link in a chat card or use **Power Table** from the character sheet's native header options (both compact and classic layouts).
- The chat link keeps the linked row's original item-specific or reference values and highlight. Use the number search for any reference rate from K0 to K100. **Post Table** posts the complete row, and **Roll K…** makes a single real 2d6 roll, highlights the selected column, and posts the raw table value. The lookup stays open.
- These are deliberately independent of weapon damage and casting workflows. They do not add character modifiers, chain criticals, spend MP or item uses, apply HP, update XP, or change previous chat cards. Use the normal item/attack/cast action for actual mechanics. A double-one reference roll returns zero without awarding fumble XP.
- Plain table posts include a clickable view link and a raw roll shortcut. Private source chat cards remain private, and standalone lookup uses the current roll mode. A blind roll does not reveal the result in the non-GM's lookup dialog.
