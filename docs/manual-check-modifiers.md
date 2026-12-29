# Manual check modifiers

Effects & Modifiers > **+ Manual modifier** can search existing statistics,
named Adventurer/Skill checks, check packages, and check Items on the actor.
Pick the exact intended scope. For example, **Adventurer checks > Climb**
and **Skill checks — Movement > Climb** are distinct rows and deliberately
use different effect keys.

| Modifier | Native path suffix | Scope |
|---|---|---|
| All named check rolls (legacy) | effect.allck | Native named check items and modern Adventurer/Skill checks; not blanket weapon damage. |
| Class / Adventurer standard rolls (legacy) | effect.allsk | Raw class/Adventurer standard roll bases and modern named checks made with a class or Adventurer level. Not flat no-class rolls, independent resistance or damage. |
| Skill checks (including resistance) | effect.allsc | Existing skill/action checks including Accuracy, Evasion and resistance. |
| Action checks (excluding resistance) | effect.allac | Existing action checks including Accuracy and Evasion, not Fortitude/Willpower/death. |
| Check package | effect.package.fine / move / obse / know | Matching Technique, Movement, Observation, Knowledge package checks. |
| Adventurer / Skill named checks | effect.checkinputmod.adv-… / skill-… | The named modern row; a newly chosen Skill check also matches a legacy native check Item by the same name. |

Previously authored exact display-name and unprefixed check-ID effects remain
supported. They intentionally retain their broader matching semantics: for
example a legacy Climb effect can affect both Climb cards. Each distinct
stored key counts at most once, and independently authored matching effects
remain additive; no effects are copied or re-applied by the formula. Modifier
names appear in the roll calculation when the prepared aggregate reconciles
exactly, otherwise the aggregate is displayed. The selected roll total
indicates net active-effect bonus/penalty using the existing sheet colors.

Neither a package, a named check modifier, nor the legacy general check keys
are new damage bonuses, nor do they rewrite Power Tables. Use the existing
damage-specific attributes for damage adjustments. Creature/NPC GM-defined
homebrew check groups remain their own manually chosen stat-block values.

Custom class check rows and native owned Check Items appear automatically in
the picker; no new action is added to the actor when applying a modifier.
