# Spell and ability activation audit (testing)

## Change and rules

The live-session report identified automatic techniques and Targeting Sight requesting rolls. The imported spells' native boolean timing fields may be false even when the original item's structured metadata contains the correct casting time. The testing runtime now uses that metadata rather than guessing by spell names. Item authors can override casting time, preparation time, or check requirement explicitly. Existing actor/item data and homebrew fields are not rewritten.

- Core Rulebook I pp. 158–159: the ordinary casting check is required even when the target cannot resist; double one fails but the MP is spent.
- Core Rulebook I pp. 174–175: Minor Action and Combat Preparation casts skip the casting check, have Success Value 0, and still pay costs. Minor-eligible spells may instead be cast as a Major Action (roll as normal). The user selects the activation before confirming costs; timing restrictions are displayed and remain subject to GM adjudication. Combat Preparation spells marked “only” retain their explicit limitation.
- Core Rulebook I p. 178: Magitech ammunition is prepared by casting; the later gun attack resolves accuracy and damage/effects. The activation card therefore does not offer immediate damage/effect application for a spell targeting ammunition. Use the attack or adjudicate the specific bullet's effect manually. This change does not build a complete loaded-bullet state machine.
- Epic Treasury pp. 178–179: Major Action Evocations use a check; Minor Action and Combat Preparation generally do not (SV 0). Specific printed rank exceptions must still be handled individually, e.g. Dispel Needle. (Technique engine changes are tracked separately.)
- Combat feats' native type categorization and existing activation flags remain authoritative. Classic badge and legacy chat labels are readable; unknown timing is not guessed.

## Audit scope and limits

The supplied SW2.5 knowledge-base snapshot contained **691 spell records**, all with a casting-time field: 556 standard Major Action, 101 standard Minor Action, 34 other/special timing records (including longer rituals, preparation-only, and phase-specific timings). The predominant timings are directly supported. Longer and bespoke timings remain visible, without advancing the clock. Special unrecognized timing gives a visibly marked GM no-check choice rather than silently guessing. The explicitly labeled Monster Knowledge phase uses the preparatory no-check rule.

Read-only spot checks of actual imported world items: Targeting Sight, Solid Bullet, Field Protection, and Energy Bolt. Their booleans were false but their existing data flags carried the canonical timing, including Minor Action on the first two and Major Action on the last two. The change applies to PCs and stat-block casting through the shared cast flow. **Targeting Sight separately has no configured status or embedded effect in the inspected content**, so its +1 Accuracy buff must be applied manually until its content metadata is reviewed; the card now tells the player when no automation is configured. No automatic effect has been invented from its name.

Inspected **308** locally available source technique entries (not a full installed pack audit): 304 have an explicit native activation flag; four Barbarous abilities do not. Three Evil Eye abilities have rank-dependent stare/activation rules and need manual review; their omitted generic timing isn't safely corrected by adding one flag. Breath of Light requires source verification before changing its timing. No source texts or compendium records are updated in this branch.

The supplied feat knowledge-base entries include incomplete parsing and mixed ability record types; no blanket classification from prose is attempted. Existing explicit combat-feat types remain in charge. Unknown or bespoke items should retain manual resolution. A complete source-content review is future work, rather than claiming every spell or feature has full mechanical automation.

## Test coverage

The pure roll helper is exercised using an injected test roller: automatic Minor Action and preparation never invoke it, ordinary major and chosen major alternatives do. Tests cover imported timing, manual homebrew overrides, special timing, spell list/card labels, and Magitech ammunition deferring damage to an attack. Existing spell casting and stat-block tests remain applicable. This does not constitute a real Foundry multiplayer or combat-session test.
