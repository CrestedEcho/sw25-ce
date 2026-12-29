# Timed spell effects and Status Effects Rings
After updating to Testing 19, cast a **new** spell. Old already-resolved chat cards are not converted retroactively.

* Authored spell status effects and embedded effects retain their modifiers. A blank embedded effect timer inherits the spell's explicit duration; authored timing, condition, and ring overrides take precedence.
* A timed character-target spell without a configured automated effect (e.g. Daemon's Tax) creates a tracking-only ActiveEffect when the user clicks Apply Effect. Its spell name, icon, real duration and source appear on the character and in the effect ledger; no unverified stat changes are created. Conditional or ambiguous durations must be removed manually.
* Instant damage, object/terrain spells and Magisphere/ammunition preparation do not receive fabricated actor effects. Use the existing manual adjudication for those.
* Remove deletes only the selected cast's ActiveEffect. A same-time correction is permitted, but advancing game time or expiration requires a fresh cast. Costs and resistance are not paid/rolled again.
* If Status Effects Rings is active, spell effects supply compatible metadata and remain native ActiveEffects; ring visibility continues to respect the module's settings. No separate custom ring is created. Disabled/expired/hidden effects must not leave a persistent ring.

## Test in Foundry
1. Open Ursella and cast Daemon's Tax, Minor Action. Click Apply Effect on the casting result card. Verify a named effect with 3 rounds in combat (30 seconds outside combat), no automated stat changes, and a matching ring if enabled. Confirm Remove clears the same effect and ring.
2. Cast Daemon's Dodge or another timed spell without authored effects. Verify tracking only; adjudicate the alternate Evasion class manually.
3. Cast Targeting Sight and verify its existing Accuracy adjustment plus ring; remove it and verify the adjustment disappears.
4. Decline an optional effect or resist a negated effect; no marker should appear. A temporary outcome uses one round. Advance the combat or world clock to expire the marker.
5. Verify a player cannot see a GM-hidden ring and the authored status-effects-rings flags of supplied embedded effects remain intact.
