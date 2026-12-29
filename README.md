# Sword World 2.5 — Crested Echo Edition (sw25-ce) for Foundry VTT

![Foundry v14](https://img.shields.io/badge/Foundry-v14-informational)
![Release](https://img.shields.io/github/v/release/CrestedEcho/sw25-ce)
![License: MIT](https://img.shields.io/badge/license-MIT-green)
[![Support on Ko-fi](https://img.shields.io/badge/Ko--fi-support%20this%20project-ff5e5b?logo=ko-fi&logoColor=white)](https://ko-fi.com/crestedecho72062)

**sw25-ce** is the Crested Echo Edition of the excellent
**[Sword World 2.5 system for Foundry VTT (sw25-fvtt)](https://github.com/jeannjeann/sw25-fvtt) by [Jean.N](https://github.com/jeannjeann)**.
It ports that system to Foundry v14 and adds automation, player-friendly sheets and chat cards on top of it, so the
maths that slows a table down (power tables, crits, MP costs, damage after defense) is handled for you while the
fine rules calls stay with the players and the GM.

> **Enjoying sw25-ce?** It's built and maintained in my free time. If it makes your sessions smoother, you can
> support development on **[Ko-fi](https://ko-fi.com/crestedecho72062)**. Every coffee helps keep the updates coming. ☕

![Classes card (parchment theme), with fictional test classes](docs/images/classes-card-light.png)

---

## What's new in CE.45

**The full playtest overhaul is now stable.** A more readable player sheet and modular GM sheets, a deliberate Post → Roll → Apply workflow, interactive critical chains, a searchable Power Table browser, reusable recovery, visible effects, class technique and feat controls, faith and fairy-contract tools, configurable companions, and native Birth & Backgrounds.

- [Complete feature list, rules fixes and QA](docs/CE45-FEATURES.md)
- [Upgrade guide and automation boundaries](docs/CE45-UPGRADE.md)
- [CE Compendium 0.4.0](https://github.com/CrestedEcho/sw25-ce-content-installer/releases/tag/v0.4.0) and [Character Creator 0.3.0](https://github.com/CrestedEcho/sw25-ce-charbuilder/releases/tag/v0.3.0)

## Contents
- [Install](#install)
- [Quick start: your first session in 10 minutes](#quick-start-your-first-session-in-10-minutes)
- [How to use the character sheet](#how-to-use-the-character-sheet)
- [Rolling dice and chat cards](#rolling-dice-and-chat-cards)
- [Combat walkthrough](#combat-walkthrough)
- [Magic and spellcasting](#magic-and-spellcasting)
- [Feats, techniques and other abilities](#feats-techniques-and-other-abilities)
- [Monsters and NPCs (for GMs)](#monsters-and-npcs-for-gms)
- [Building content: races, classes and rules (for GMs)](#building-content-races-classes-and-rules-for-gms)
- [Tips, troubleshooting and FAQ](#tips-troubleshooting-and-faq)
- [No rulebook content included](#no-rulebook-content-included)
- [Support the project](#support-the-project)
- [Credits](#credits)
- [License](#license)

---

## Install

1. In Foundry's **Setup** screen, open **Game Systems** and click **Install System**.
2. Paste this manifest URL at the bottom and click **Install**:

   ```
   https://github.com/CrestedEcho/sw25-ce/releases/latest/download/system.json
   ```

   This link always points to the **latest full release**. Foundry's **Update** button picks up new versions
   automatically, and every version is listed on the [Releases page](https://github.com/CrestedEcho/sw25-ce/releases)
   with notes in [CHANGELOG.md](CHANGELOG.md).
3. Create a world and choose **Sword World 2.5 (CE Edition)** as its game system.

| | |
|---|---|
| Foundry VTT | **v14** |
| System id | `sw25-ce` (installs **next to** the original `sw25` system, it doesn't replace it) |
| Languages | English, 日本語, 한국어. New sw25-ce text is English only for now. |
| Older Foundry | Use the [original sw25-fvtt](https://github.com/jeannjeann/sw25-fvtt) on v13 or older. |

> **Always back up your world and installed packages before updating.** See the [CE.45 upgrade notes](docs/CE45-UPGRADE.md) for the update sequence, tested features, and manual mechanics.

---

## Quick start: your first session in 10 minutes

**GM, before the session**
1. Create your world with sw25-ce and invite your players (Foundry *Configure Players*).
2. Build or import the races, classes, feats, spells and items your table uses (see
   [Building content](#building-content-races-classes-and-rules-for-gms)). Keeping them in **world compendiums**
   lets players drag them straight onto their sheets.
3. Give each player ownership of their character. Player character tokens are linked to their character
   automatically, so damage on the token is damage on the sheet.

**Player, making a character**
1. Create an Actor of type **Character** and open it.
2. **Drop your race** on the sheet. It fills in the race name, the A–F creation dice, the starting racial abilities
   and any bonuses the race carries (for example extra MP or Defense that grow at level 6 and 11).
3. On the race card, click **Roll all A–F** (or roll each score). The dice are posted to chat so everyone can see
   them, and the scores are filled in for you.
4. **Drop your classes** (item type *Class*) and set their levels on the **Classes** tab. Features, feats and
   techniques that a class grants appear automatically at the right level; picks you have to choose yourself are
   prompted.
5. Add weapons and armour, then **drop them on an equipment slot** to equip them (gear never equips itself).
6. Pick your combat feats by clicking an empty feat slot. Slots unlock as your Adventurer level goes up.

You're ready to play. Everything below explains each part in more detail.

---

## How to use the character sheet

### Classes, Skills & Checks, and Feats
- **Classes card.** A table of every class × stat. **Click any number** to roll 2d6 + class level + stat bonus;
  **hover** to see exactly how the number adds up.
- **Skill checks.** Every package check (Technique, Movement, Observation, Knowledge…) has a dropdown listing all
  your classes, your Adventurer level and *none*. The chosen class is always named on the chat card so the GM can
  verify it. Homebrew classes work the same way.
- **Adventurer Rolls.** Climb, Strength, Jump, Detect and Swim, each Adventurer level + ability bonus, one click.
- **Feats panel.** Chosen feat slots, automatic feats from your classes, racial feats, non-combat feats and the full
  list, all in one place.
- **Class abilities.** Techniques, spellsongs, stunts, evocations, aspects, tactics, infusions, barbarous skills and
  essence weaves get their own sections as soon as one of your classes can use them.

### Combat tab
- **Attack, Evasion and Damage** stats at the top. Click Accuracy to start an attack (see the
  [Combat walkthrough](#combat-walkthrough)).
- **Weapons list** with Power / Crit / Bonus for each weapon. Weapons with a second grip get a **1H/2H switch**,
  and accuracy, power and the attack card follow the grip you pick.
- **Equipment Card** with a slot for each body location, plus the **Consumables belt**: put potions and herbs in
  belt slots and click one to use it.
- **Feats quick-use row.** Your slotted and automatic feats as buttons, so you don't have to change tabs mid-fight.
- **Initiative button.** Rolls 2d6 + bonus, posts a card with the full formula and sets the result on the combat
  tracker (adding your token to the combat if needed).
- **Resources card.** Counters for ammunition, magispheres, daemon's blood and similar consumables, with − / +
  buttons. Drag a Resource item onto the sheet to add one.
- **Effects and manual modifiers.** Active effects under the vitals and the Effects section identify affected attributes. Add a scoped manual modifier there, or use the advanced settings for a
  **manual value** (replaces the calculated number; typing one ticks *Lock* for you) for HP, MP, Defense, Evasion,
  loot and more. Use this for anything your table rules on that the sheet doesn't know about. Each modifier can have
  a short **"why" note**, which shows up in the chat-card breakdown.

### HP, MP and resting
- When your **max HP or MP goes up** (level up, a race or feat bonus, an effect), your current value goes up by the
  same amount. When max goes down, current is capped at the new max.
- **Soulscars** sit next to HP/MP with + / − buttons.
- **Sleep 3h / Sleep 6h** buttons ask whether the character is fed, sheltered and has bedding, then apply the
  recovery for that rest length from your rulebook. No proper rest means no recovery, and a card says so.

### Bio and Session Notes
- The **Bio** tab shows the race portrait, appearance and description, plus your Biography and Background.
- The **Session Notes** tab keeps a campaign diary on the character: *New Session* numbers and dates each entry,
  entries are grouped by story arc, and you can search them.

---

## Rolling dice and chat cards

- **Power-table rolls are built in.** Type `/rp k10@9+3` (or `/r p10 @9 +3`) in chat: Power 10, crit on 9, +3.
  The damage workflow shows each critical and invites the next roll, with the running total and no extra module needed.
- **Damage card.** A big total, then the dice, the table result, the bonus and every crit on labelled rows, with an
  expandable breakdown.
- **Apply panel.** Apply damage or healing to targeted tokens as Physical / Magic / Fixed, to HP or MP, with ×½, ×2
  and other multipliers. Defense only counts against physical damage. To apply to tokens you don't own, a GM must
  be online.
- **Part picker.** For monsters with several parts (head, body, wings…), choose which part dodges or takes the hit.
- Rolls are real Foundry roll messages, so dice sounds, *Dice So Nice!* and the roll mode (public, GM-only…) all work.

**Power roll format, in short:** `/rp k<power>@<crit>+<bonus>`. Example: `/rp k20@10+3` means Power 20, crits on
10, +3 damage. More options are in the [manual](docs/MANUAL-en.md#chat-commands-custom-commands).

---

## Combat walkthrough

1. **Start combat.** The GM adds tokens to the combat tracker; players click **Initiative** on their sheet.
2. **Declare** abilities that must be announced before an attack (they show a **Declare** chip). Declared
   supported abilities apply to their matching action; check the feat description for any manual risk or special conditions.
3. **Attack.** Target the enemy and click your weapon's **Accuracy**. One attack card appears with **Accuracy**,
   **Evasion** and **Damage** buttons. The defender rolls Evasion from the card, and the card shows **HIT / MISS**
   once both rolls are in.
4. **Roll damage** from the same card. Each critical result invites another roll; the card records the running total and modifier breakdown.
5. **Apply it.** Use the apply panel on the damage card; Defense is subtracted automatically for physical damage.
6. **Use abilities.** Abilities with a cost have a **Use** button that spends the MP/HP listed and posts the card.
   Dice costs (like `1dHP`) are never auto-spent: the card gives you a roll button and you pay it yourself.

Very situational rules (cover, positioning, Dodge's crit timing and the like) are deliberately **not** automated.
They stay with the players and GM, as they would at a real table.

---

## Magic and spellcasting

- Click **Cast** on a spell to open the **cast window**: choose options, see the final MP cost (Mako Stones
  included) and pay.
- The card exposes **Roll Casting** only for spells that require that check; after rolling, use applicable target resistance controls, roll damage/healing as needed, and apply the result. No-check spells skip the casting roll. A manual effect shows its actual instructions without inventing a generic damage roll.
- The **Magic** tab lists each school with its Magic Power. **Show All Spells** lists everything with the same Cast
  button, and an **Other spells** section catches anything that doesn't match a school.
- If a school's dropdown is left empty, it uses your casting class automatically (**Auto (Class)**).
- Supported effects have explicit Apply/Remove controls and duration tracking. Context-sensitive magic stays manual; no effect is applied just by posting.
- Monsters and NPCs cast from their stat block through the same window. Monster spells without a damage formula
  post their description **whispered to the GM** by default.

---

## Feats, techniques and other abilities

- **Combat feats** only count when they sit in a feat slot or were granted automatically by a class or race. A feat
  just lying in the inventory adds nothing, which keeps bonuses honest.
- **Use** spends the listed MP/HP cost and posts the ability's card with its roll buttons. **Declare** marks an
  ability for your next attack.
- **Bard songs** gain and spend notes from the Bard section; class counters such as Rhythm, Qi and Edge show in
  their class's own section.
- Clicking an ability's **icon** posts its card to chat, so you can show the table what it does.

---

## Monsters and NPCs (for GMs)

- A **stat-block sheet** with Play and Edit modes: a dice button for every check, HP/MP for each part, loot rolls
  and an inventory.
- **Loot** drops are real, draggable, priced items (for example *Pelt ×5, 50G each*), so players drag loot into
  their inventory instead of writing it down. Loot bonuses from feats and items are added to the roll.
- **Sword Shards** boost monsters *and* NPCs (extra HP/MP and better Fortitude/Willpower, marked in purple).
- **Unique skill editor**, weakness reveal, and **Hostile / Neutral** toggles that colour the token.
- **Fellow card**: a player-facing card for NPCs who join the party, with a 1d action roll and an MP bar.
- Click the round **token portrait** to change the token art.

---

## Building content: races, classes and rules (for GMs)

sw25-ce ships the **tools**, not the book content (see [below](#no-rulebook-content-included)). You enter the races,
classes, feats and spells your table uses, and the sheet does the rest. Keep them in world compendiums so players
can drag them onto their characters.

### Rules: bonuses that apply themselves
Items that change numbers (races, classes, feats, techniques, gear) have a **Rules** editor on their sheet. Each rule
is a key, a value and a mode (`add` by default; also `multiply`, `override`, `upgrade`, `downgrade`), with an
optional level range. Some common keys:

| Key | What it changes |
|---|---|
| `hp.bonus`, `mp.bonus` | Max HP / MP |
| `defense.bonus`, `evasion.bonus`, `move.bonus` | Defense, Evasion, movement |
| `loot.bonus` | Loot rolls |
| `check.all.mod`, `check.<id>.mod` | All checks, or one check (for example a −4 armour penalty on one check) |
| `attack.accuracy`, `attack.extraDamage` | Weapon accuracy and extra damage |
| `ability.<stat>.bonus` | A stat bonus |

**Example (made-up numbers): a race whose bonus grows with level.** On a race item, `level_min` / `level_max` are checked against the
character's Adventurer level, so one item covers every tier:

```json
[
  { "key": "mp.bonus", "value": 5, "level_min": 1, "level_max": 5 },
  { "key": "mp.bonus", "value": 10, "level_min": 6, "level_max": 10 },
  { "key": "mp.bonus", "value": 20, "level_min": 11 }
]
```

On a class item the level is the **class level** instead. Weapons, armour and gear rules only apply while equipped.

### Grants and choices
Class and race items can **grant** feats, techniques, spells, features or languages at a given level, and offer
**choices** ("pick one technique per level"). Granted items appear by themselves; pending picks are prompted. The
**Resync Class Grants** macro in the system's macro compendium re-checks every character if you edit a class later.

### What's automated, and what isn't
sw25-ce automates the main, number-heavy mechanics. Rare, situational rules and one-off effects stay as
**description cards** for the table to adjudicate, and prerequisites are written in the description rather than
enforced. Nothing is hard-coded to a specific class name, so homebrew works the same as official content.

---

## Tips, troubleshooting and FAQ

**Max MP shows the right number but current won't fill up.** Update to the latest release; current HP/MP now follow
the max after every bonus is applied.

**I added a manual value in Overrides and nothing changed.** A manual value needs **Lock** ticked. It ticks itself
when you type a value; if you use a modifier instead, it's always added.

**A feat isn't giving its bonus.** Put it in a feat slot (or make sure a class granted it). Feats in the inventory
don't count.

**Damage I applied to a token didn't reach the sheet.** Player character tokens are linked automatically; for an
older token already placed on a scene, open its token settings and tick *Link Actor Data*.

**Can I use this with the original sw25 system installed?** Yes. They install side by side with different ids.

**Found a bug or have an idea?** Please open an [issue](https://github.com/CrestedEcho/sw25-ce/issues) with what you
did, what you expected and a screenshot if you can.

More detail on every tab and item type is in the manual: [English](docs/MANUAL-en.md) · [日本語](docs/MANUAL.md).

---

## No rulebook content included

This system is a **toolkit**: sheets, dice, cards and automation. It does **not** include text, spells, monsters,
items or other content from the Sword World 2.5 rulebooks. You and your players need the official books to play;
enter the content you need from your own copies.

The one exception is the bundled **unofficial community power table** (Power 0–100), which the power rolls use.
A filled row in your world's *Reference Power Table* journal still takes priority for that Power.

Sword World 2.0/2.5 is © Group SNE and © KADOKAWA. This is an unofficial fan project, not affiliated with or
endorsed by them.

---

## Support the project

sw25-ce is free and always will be. If it helps your table, you can buy me a coffee on
**[Ko-fi](https://ko-fi.com/crestedecho72062)**. Support goes straight into more features, fixes and time spent on
the system. Bug reports, ideas and sharing the system with other Sword World groups help just as much. Thank you!

[![Support on Ko-fi](https://img.shields.io/badge/Ko--fi-support%20this%20project-ff5e5b?logo=ko-fi&logoColor=white)](https://ko-fi.com/crestedecho72062)

---

## Credits

**Original system: [sw25-fvtt](https://github.com/jeannjeann/sw25-fvtt) by [Jean.N](https://github.com/jeannjeann)**
(MIT License, © 2024 Jean.N). sw25-ce would not exist without it. If you enjoy it, please support the original
author ([Ko-fi](https://ko-fi.com/X8X415YUSP), [OFUSE](https://ofuse.me/o?uid=81619)).

Original contributors, as listed in the original README:
- Translations: Japanese, [Jean.N](https://github.com/jeannjeann); English, [kuouvadis](https://github.com/kuouvadis);
  Korean, [CC8788](https://github.com/CC8788)
- Development support: [kuouvadis](https://github.com/kuouvadis), [HikariNoTsurugi](https://github.com/HikariNoTsurugi),
  [keyslock](https://github.com/keyslock), [Airamhh](https://github.com/Airamhh), [Ryotai](https://github.com/ryotai-trpg)

The original README is kept unchanged at [docs/README-original.md](docs/README-original.md), and the original
version history is in [CHANGELOG.md](CHANGELOG.md).

**Crested Echo Edition:** [CrestedEcho](https://github.com/CrestedEcho), with a Foundry v14 port and the features above.

**Third-party assets:**
- The original system is based on the Boilerplate system template.
- [MingCute icons](https://www.mingcute.com/), Apache License 2.0, © 2025 MingCute Design.
- [game-icons.net](https://game-icons.net/) icons by Lorc, Delapouite, Sbed and Zeromancer (CC BY 3.0). The full
  list is in [CREDITS.md](CREDITS.md).

## License

[MIT](LICENSE.txt). The original copyright notice (© 2024 Jean.N) and the permission notice are kept unchanged.
sw25-ce's changes are © 2026 CrestedEcho under the same license.

**Changes from the original:** sw25-ce is a modified version of sw25-fvtt 2.4.1. It is ported to Foundry v14,
the system id is `sw25-ce`, and it adds the features listed above. Every change is in the git history and in
[CHANGELOG.md](CHANGELOG.md).
