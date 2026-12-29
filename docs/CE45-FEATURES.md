# What's new in CE.45

CE.45 brings the complete tested workflow overhaul into the stable Sword World 2.5 CE system for Foundry VTT v14. The companion releases are [Compendium 0.4.0](https://github.com/CrestedEcho/sw25-ce-content-installer/releases/tag/v0.4.0) and [Character Creator 0.3.0](https://github.com/CrestedEcho/sw25-ce-charbuilder/releases/tag/v0.3.0).

## Character sheet and everyday play

- Persistent HP/MP and condition summary, accessible combat checks, active modifiers highlighted with sign and readable contrast, current weapon and attack/evasion class controls, visible fumble count and loot roll.
- Independent expandable Favorites and Equipment cards; compact spell/technique tables with consistent icons, timing, reference Post and action controls; destructive item controls only in Edit mode.
- Skills & Checks with individual icons, expandable concise descriptions, applicable classes and restrictions. Existing biography, character journal and session notes remain.
- Responsive layout: fixed clipped labels, overlapping expanded rows, unreadable yellow headers, text wrapping at narrow widths and large UI font sizes, dead space and scrolling in sheets and chat.

## Roll and chat workflow

- Explicit **Post → Roll → Apply**. Reference posting costs nothing. Use/cast dialog confirms resource spending and optional adjustments; the posted card supplies the next relevant check instead of rolling automatically.
- Power Table browser in character options, chat links to the exact table, and roll buttons from reference panels. Displayed Power rows and critical thresholds agree with the roll source; all 101 bundled rows audited, including Power 96 correction.
- Interactive damage chains: each critical invites the next roll, shows the running total and modifiers, and preserves appropriate snake-eyes/fumble behavior. Named breakdowns show the source of adjustments.
- One recovery workflow: roll a dose independently, choose its actual recipient afterwards, apply once and roll another from the same source without losing its snapshot. No irrelevant Power/Crit/Bonus controls on ordinary consumables.
- Loot check is just a roll; receiving items, XP awards, GM decisions and unusual table effects remain explicit.

## Spellcasting and effects

- Corrected activation metadata, casting timing, missing spell levels/range shapes, fairy element data and erroneous Power assumptions. A casting check button appears only when required; permitted resistance choices and target Willpower/Fortitude checks use the shared contest flow.
- Reviewed 629 canonical spell profiles: 74 Power, 6 fixed healing, 32 effect-first, 168 duration tracking, 334 manual and 15 deferred ammunition. Standard damage, healing, supported MP damage and numeric effects reuse the existing engines. Distinct creature/healing restrictions are respected.
- Manual one-off spells show a single concise instruction and the actual effect; no repeated automation disclaimers, invented damage rolls or false claims of effects being applied. Area protection may track duration without falsely applying unconditional Defense. Material costs and special procedures remain manual.
- Applied effects have visible duration, supported scoped modifiers and manual correction/removal options. Where compatible, the optional Custom Status Rings module can display effects on tokens. Fixed monster mechanics remain GM-private.
- Priest faith card shows deity portrait, linked journal, rank, grants and upcoming spells; selecting or changing faith follows class-grant rules. Fairy Tamer contracts track elements, gem requirements, holder capacity and renewal with clear eligibility explanations.

[Spell profiles](SPELL-RESOLUTION-PROFILES.md) · [Casting](TESTING5-CASTING.md) · [Priest deity card](PRIEST-DEITY-CARD.md) · [Fairy contracts](FAIRY-CONTRACT-QA.md)

## Techniques, feats, creation and companions

- The class Techniques Engine shares activation, payment, resolution and effects across its nine ability families, retaining distinct class-specific counters, visual sections, manual edits and applicable reset/rest controls.
- Compact technique cards avoid repeated phase labels; overrides belong in the activation dialog. Standard effects use verified metadata; special class procedures retain manual instructions.
- Feat ledger distinguishes earned odd-level slots, class bonus slots, automatic grants and racial abilities; unavailable feats show why rather than silently being active. Declaration is separate from free reference posting and tracks supported action scope and risk. Ranked abilities expose earlier ranks for reference.
- Native Birth & Background Items can populate valid new-character starting data and class choices; legacy/unverified records and changes to existing characters remain guarded. The creator and Level-Up module reuse the CE rules API.
- Configurable class companion sections, including homebrew classes, can link owner-controlled NPC/monster actors, preview/open sheets and place summons with explicit GM participation where required. No ownership or spell costs are granted implicitly.

[Technique cards](TECHNIQUE-CHAT-PRESENTATION.md) · [Previous feat ranks](FEAT-PREVIOUS-RANKS.md) · [Class companions](CLASS-COMPANION-SECTIONS.md) · [Companion permissions](COMPANION-LINKS.md)

## GM, encounters and monsters

- Modular NPC/monster sheets with persistent per-part vitals, Actions, Magic, Loot & Inventory, Effects, Person/Ecology and Notes. Independent tab scrolling and expandable item/spell details; Play/Edit modes.
- Drag existing compendium items into loot result rows; named results, thumbnails, quantity, editable optional unit price, and a choice to copy to inventory. GM-only loot resolution does not silently grant gear.
- Independent XP reward field. Encounter-level choice of fixed or rolled NPC initiative. Optional homebrew Skills & Checks tab with explicit custom/per-check modifiers, fixed or dice results and no forced contest button.
- Native spell actions for monsters, appropriate casting/resistance buttons, private fixed values, supported stat-block effect application. Token Flip self-reference repair preserves intentional actor transformations and existing art.

[Statblock libraries](STATBLOCK-MODULAR-LIBRARIES.md) · [NPC initiative](NPC-INITIATIVE-OPTION.md) · [Token Flip repair](TOKEN-FLIP-IMPORT-REPAIR.md)

## Companion content

0.4.0 has 14 packs: 5,786 entries and 653 folders. New material includes 422 reviewed 2.5 items, 661 optional 2.0 conversions kept separate, 570 Birth & Background items, 41 illustrated deity journals, 1,333 standalone ability icons, 799 source-linked loot entries, and 24 optional GM testing adventurers with four poses each. Original stable pack/document identities are retained.

## Quality checks and boundaries

The final candidate passed 781 applicable system regression tests (34 optional fixture tests skipped), 302 source syntax checks, 26 creator tests, stable ZIP checks and GitHub Actions for all three packages. All 6,439 content documents/folders match their tested counterparts after namespace normalization, every LevelDB pack opens, and all 5,036 distinct image references resolve. No existing template fields were removed.

Do not confuse automated coverage with full tabletop adjudication: certain situational feats (including Mana Strike's Magic Power choice, risk and distribution), spell-specific procedures and area/conditional effects remain manual. Review the rules at the table when needed. Tests are not a substitute for a backed-up real multiplayer world smoke test.

[Upgrade and backup guide](CE45-UPGRADE.md) · [Changelog](../CHANGELOG.md)
