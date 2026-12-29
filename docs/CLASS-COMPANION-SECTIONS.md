# Configurable class companions
The class Item **Details → Companions & summons** editor is available to item owners.
* Default: uses the existing five standard class categories when appropriate; otherwise no dedicated group.
* Enable companion section: set the title, subtitle and minimum class level. A built-in class retains its established group ID. Homebrew classes get a group specific to their embedded class Item.
* Independent section: useful when duplicating a built-in class for a homebrew variant, even if it retains the original class slug.
* Disable: linked actors are preserved, but the section cannot link or summon until re-enabled. A removed or replaced class keeps previous references available to open/unlink.

Save companion settings on the class Item. Drop it onto a character (for an existing character, edit the embedded class rather than its compendium source), then open Magic & Techniques. Edit Mode allows linking only existing world NPC/monster Actors owned by a party player; Play Mode provides Open and Summon for available linked creatures. No actor is copied, no permission is granted, and no spell/MP/action cost is automated. The minimum level controls this class section, not the generic Other Companions manual area.

## Quick QA
1. Make a fresh Class/Skill Item named Necromancer. Enable a section titled Undead Servants, level 3; save.
2. Add to an actor at level 2. The section is visible but locked. Increase to 3; change to Edit mode and link a player-owned Skeleton. In Play mode, Open and Summon remain.
3. Rename the class or section; links remain. Disable it, lower level or remove class; the existing links remain available to open/unlink, but new class links and summoning through that section are blocked. Restore the original embedded class setting and level to regain controls.
4. Existing Daemonologist, Conjurer, Sorcerer, Rider and Fairy Tamer categories continue to use their original IDs. Older items and actors need no migration.
