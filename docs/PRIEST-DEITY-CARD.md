# Priest deity card

The Magic tab shows a character's existing Priest class faith even when the actor has no divine spells. The card is present in both classic and compact layouts and does not change the existing spell table, casting pipeline or rules engine.

- The embedded Class/Skill item is the source of truth for the deity choice, basic spells, required levels and specialized spell grants. The Gods compendium supplies the journal, portrait thumbnail, canonical rank, title, holy symbol description and display names only.
- The owner may choose an unset faith in Play or Edit mode. Changing an existing faith requires Edit mode and a confirmation; the existing class-grant synchronizer removes only its own obsolete automatic grants and adds the new eligible spells. Exact manually owned spell records remain manual and are not duplicated.
- Owners can explicitly sync missing learned spells in Edit mode. An unavailable or inaccessible journal does not prevent class grant processing; no new deity choices or spell grants are inferred from lore-only journal metadata. Journal access is rechecked when opened.
- Known, missing, upcoming and overridden/not-granted specialized spells are displayed separately. Holy symbol equipment remains a player/GM responsibility; the card is not a new enforcement rule.

Testing content audit (0.3.9-testing.8): all 41 deity journals have full art and thumbnail assets. The 30 configured Priest deity choices resolve to journals, and all 150 specialized spell references and levels match the corresponding journal data. Eleven additional journals are supplementary, lore-only, legacy or local campaign records and were not automatically enrolled into the class.

QA: actual templates and rendered card tested with both layout modes, Edit/Play, player/observer permission, missing journal, unset faith, class levels, manual grants and denied journal access. Browser fixtures using the actual 30 configured deity records and both test Priests were checked at 220, 280, 360, 480 and 620px, 13px and 20px root font, light/dark; the header, action and progression badge contrast measured at least 6.97:1, with no clipped or overlapping tested elements. Not a live Foundry multiplayer test.
