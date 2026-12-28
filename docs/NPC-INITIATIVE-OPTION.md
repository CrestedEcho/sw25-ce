# Per-encounter NPC / monster initiative option

Sword World fixed NPC and monster Initiative remains the default. In the GM's
combat tracker, before initiative is locked, the optional checkbox **Roll NPC /
monster initiative (house rule)** uses 2d6 + (fixed Initiative − 7). The fixed
stat-block value (including a prepared override) supplies the bonus; a legacy
preemptive value is used where needed. Unconfigured zero Initiative does not
become an accidental random value. This is a house rule, not a change to RAW.

The checkbox is saved only to that combat encounter, not a world setting or
actor. It affects both the individual combatant roll and the built-in side
Initiative button; the latter refreshes older fixed results when switching to
rolled and refreshes previously rolled results when switching back to fixed.
It does not reroll already-recorded results of the same mode. The established
PC checks, PC natural-1 rule, tie handling, side ordering, turn progression and
whole-combat lock stay unchanged; no extra monster fumble rule is invented.
The GM can unlock initiative before changing the mode. Individual hidden NPC
roll messages are whispered to GMs.

Validation: native Combat.rollInitiative and side-roll paths exercised with
Foundry services mocked; real tracker render hook and checkbox action exercised
with JSDOM. Real Foundry disposable-world smoke testing is still recommended.
