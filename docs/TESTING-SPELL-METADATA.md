# Testing spell metadata correction

The testing content module's source catalog exported all 629 spells with native
`system.level: 1`, although its existing source flags specify actual levels 1–15.
The testing-only packaging step repairs the 593 mismatches. It also fills missing
range/shape and timing fields using exact source text, maps explicitly documented
fairy elements into the native contract fields, and corrects two verified
absolute critical thresholds (Shining Spot 9 and Earth Hammer 12). No stable
package/world has been changed.

The player sheet, spell reference card and NPC/monster spell profiles read the
native spell level. For NPC/monster profiles, a native school/type wins over
historical flags and an absent/empty bucket falls back to known metadata. This
also allows native-only homebrew spells to appear in the correct profile.
Compendium spells are filtered by the configured profile level, with applicable
fairy contracts; manually embedded spells above the profile's level remain
visible with the existing warning for GM review. A native level 1 is respected
when a user edits a spell to that level. No world migration tries to infer
whether a level 1 spell was intentionally customized.

**Testing-world update:** update both CE Testing and its Testing content module.
The source compendium will show the corrected entries. A spell already imported
onto an actor is a separate document, so installing the release does not
overwrite it. Freshly import an affected catalog spell when desired (or compare
the source flags to the current editable level and edit manually), retaining
custom resource settings, effects and descriptions when appropriate. The 531
spells on the packaged test adventurers already had correct native levels; the
516 exact catalog copies also receive verified missing metadata and fairy alias
repairs. Fifteen independent bibliomancer spells remain intact. Already imported
test adventurers may likewise be reimported to obtain the updated metadata
without modifying existing copies.

Known remaining metadata concerns intentionally not repaired here: 17 numeric
Power entries where conditional/caster-dependent effects require review; bullet
critical deltas are not absolute spell thresholds; 150 deity-specific entries
have source affiliation but the native deity selection is a different identifier
scheme. No uncertain automation is inferred from source prose.

Test scope: the spell card metadata helpers and NPC/monster profile selection
are exercised directly in unit tests, including homebrew edits, legacy native
fallback, and fairy contract/level filtering. Foundry's running UI and linked
existing world documents require a manual smoke check in a disposable test world.

When a corrected installed catalog proves an exact match to an old world/owned
duplicate (same compendium document ID, name, source, slug, original school and
canonical level, and the old native level is still 1), stat-block cast lists
use the corrected catalog spell. The stale owned copy remains visible with
**Review/update** and can be posted or edited but cannot automatically cast.
At sufficient profile level, the corrected catalog version is offered
separately. In Edit mode the GM may choose **Keep custom level**, explicitly
confirming that the old native value is an intentional house rule; this stores
only an override flag on that owned spell, never changes its level or other
data. Different provenance, edited school, other native levels and independent
homebrew are not flagged. If the repaired catalog is not installed or no exact
match exists, old values remain untouched and require manual review.
