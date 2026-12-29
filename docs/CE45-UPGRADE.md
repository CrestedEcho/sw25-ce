# CE.45 stable update

A coordinated promotion of CE Testing 1–25, not a separate system installation.

## Install / update sequence

1. In Foundry Setup, back up the world, system and modules first. Save a separate copy of your manually imported or edited world compendiums.
2. Update Sword World 2.5 CE to `3.0.0-ce.45-release` using its existing manifest. Package ID is unchanged: `sw25-ce`.
3. Update `sw25-compendium` to 0.4.0, then `sw25-ce-charbuilder` to 0.3.0. Keep each existing package ID and enable the modules in the world as before. These are Foundry v14 releases.
4. Launch a copy of the real world first, as GM. Check PCs, NPCs, current HP/MP, gear, journal, scene tokens and Token Flip faces; test a player account as well. Verify a spell, healing item, declared feat, technique, loot roll, and companion summon. Backups must include module art and assets.
5. Do not change a testing world's system ID to migrate it into production. Testing packages and their manifests are independent.

The module update refreshes module packs; it does not overwrite individually imported world compendium documents, embedded actor Items, or customized actors. For manually copied packs, review and synchronize selected fields by matching existing IDs/slugs after making a backup; avoid bulk replacing player-owned items or custom descriptions. Unmodified spell copies receive runtime resolution profiles when canonical metadata matches; old edited copies retain their own authored behavior. Newly imported records include corrected metadata and art. Use fresh chat cards, not previously posted cards.

The existing migration hooks run GM-only; defaults are read without destructive conversion. Token Flip repair is restricted to matching self-reference markers. Rest, sleep, HP/MP, active effects and world data remain in the original stable namespace. This is not a guarantee against all interactions with third-party modules; the first startup should be in a backed-up copy.

## Highlights

- Responsive player, NPC and monster sheet layout, Favorites and Equipment sidebars, expanded check/ability/item descriptions, compact readable chat cards.
- Active effects and scoped modifiers, Power Table library and staged critical chains, spell checks/resistance, dynamic recovery, and class-specific techniques, familiars, deity selection, feat ledger and native backgrounds.
- GM loot, XP reward field, optional NPC checks and initiative choices.
- Companion compendium: 422 expanded 2.5 items, 661 optional legacy conversions in a separate pack, 570 birth/background items with clear legacy/reference restrictions, 629 reviewed spell records, ability/loot images, deity portraits and 24 optional GM testing adventurers.

## Automation boundaries

The system intentionally does not model every individual spell, feat or situation. One-off spell effects, conditional mitigation and variable components are resolved manually with rules guidance; some spells track duration without applying a numerical effect. Deferred ammunition is resolved through the gun attack. The feat audit also identified Mana Strike's selection of Magic Power, risk and multi-target distribution as manual adjudication; do not rely on the current numeric bonus. Additional conditional feat automation (including some Mako, spell modifiers and passive grants) remains follow-up work. No rulebook text is bundled with the system.

The final release candidate must pass source and ZIP checks for all three packages. These automated checks are not a substitute for a real Foundry multiplayer test using a disposable copy of the campaign. Do not install the new packages into the live world without a backup and an intentional GM update.
