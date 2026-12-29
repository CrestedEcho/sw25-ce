# Canonical spell resolution (Testing 25)

629 entries from the CE content catalog (0.3.9-testing.8) are reviewed in a data-only registry:

- 74 standard Power rolls (including HP healing, damage and MP damage).
- 6 fixed healing spells.
- 32 effect-first spells.
- 168 duration tracking spells.
- 334 manual-resolution spells and 15 deferred-ammunition spells.

The standard entries reuse existing casting, resistance, Power, damage/healing
and Active Effect workflows. Some Power spells have additional shared effects.
Unique or conditional rules remain visible in concise manual instructions;
duration tracking is not a claim that a conditional modifier is automated.
The card uses one manual-resolution cue, not repeated warnings. Area protection
tracks duration without incorrectly applying a general Defense modifier.
Ammunition is resolved with the subsequent gun attack; unusual resource
transfers, narrative effects, material requirements and one-off procedures
remain manual. HP costs use the existing resource payment flow. The user can
adjust extra resource costs in the cast dialog.

Profiles match original catalog identity, source metadata, description, Power
rating and native status. Homebrew, edited records and custom embedded effects
retain authored behavior. Existing unmodified copies need no compendium
re-import. No actor or compendium documents are migrated by the registry.
Use freshly posted cards to test; previously posted chat messages retain their
original workflow data.

Regenerate from the normalized canonical catalog with:
`python tools/generate-spell-resolution.py <sw-spells-source-directory> module/data/spell-resolution-registry.mjs`.

The regression fixtures cover manual-only spells, healing restrictions, MP
damage, numerical and tracking effects, and HP cost handling. No unique
spell-specific macro or new dedicated spell engine is introduced.
