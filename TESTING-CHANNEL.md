# CE Testing release channel

The `testing` branch builds the same canonical code with an independent system
identity, `sw25-ce-test`. The packager transforms a disposable staging copy
instead of changing the canonical source namespace. Its tests are run twice
(canonical source and transformed runtime). No changes to stable `main` are
needed to release a testing build.

**Foundry V14 installation manifest:**
https://raw.githubusercontent.com/CrestedEcho/sw25-ce/refs/heads/testing-manifest/system.json

Install as a new system, then create a new world selecting **Sword World 2.5
(CE Testing)**. Do not modify the system ID of an existing stable campaign.
Use matching test companion modules; stable-only modules may not load in the
new system. Exported stable world documents can contain stable namespace flags,
system asset paths and compendium UUID references requiring conversion.

Every push to `testing` runs the test-release workflow. A successful build
publishes a versioned prerelease tagged `testing-v3.0.0-testing.N` and updates
the persistent manifest on the manifest-only `testing-manifest` branch. These
tags are separate from stable release tags and are never made GitHub's latest
release. The old testing manifest remains usable if a new build fails.

To merge a tested feature into stable, review/promote the canonical source
changes, excluding testing-specific workflow, tooling and documentation. The
testing packaging transform is deliberately not embedded into the actual
mechanics source.

## Compact player sheet experiment

The default character sheet in this testing channel is now the compact layout. Use the
window header's **Classic layout** button to return to the original sheet, or **Compact
layout** to switch back. The preference and favorites are per user; actors, items and
mechanics are unchanged. Fellow and NPC/monster sheets still use their original layouts.
An existing explicitly enabled Equipment Card stays available, and can be toggled from
the sheet header.

Actions use existing CE attack cards, item rolls and spell/technique workflows; the
**Use** button on consumables uses the existing belt consumption behavior. For a free
reference, expand the row and choose **Post reference**. Spells retain both Post
(description only) and Cast (existing metamagic/Mako dialog). Individual skill rolls
continue to post check results directly and do not apply a target effect.

The original Journal/session history, biography, language fields, gear slots, wallet,
all spell schools, class techniques, feat management, equipment, resource and manual
modifier controls remain available. Core package values are base references; each
actual skill check displays its own saved class and situational modifiers.
Star rows to add/remove your favorites and use Arrange to reorder. Original shared
actor bookmarks are still available under Character.

The test release is a presentation change; runtime playtesting in a v14 test world is
still required. Suggested smoke test: open a fighter and a Bard, switch all tabs,
pin/reorder/remove a skill and item, use an attack and a skill check, resolve a spell
with Mako, spend a technique resource, and verify sleep, Journal and Classic layout.

## Live-session follow-up: regression checklist

This preview is isolated from production. Before promoting any change, validate
the following in a throwaway Foundry V14 test world with the CE Testing system
and, where needed, its matching compendiums:

1. Create a Fencer with a rapier. Compare its effective critical threshold in
   the weapon row, attack card, and damage card. Repeat with a situational
   critical modifier and confirm the base weapon record is unchanged.
2. Open a weapon, spell, or technique power lookup. Compare the displayed K row
   with the row used by the power roll. Confirm the first natural double-one
   damage roll fails without adding damage modifiers; distinguish a double-one
   on a critical continuation from an initial failure.
3. Cast an explicitly automatic Minor Action spell (e.g. Targeting Sight).
   Check timing and MP payment without a casting check. Apply its +1 Accuracy
   manually if the imported spell lacks structured effect metadata; the existing
   Targeting Sight entry needs a separate content audit. Confirm Major Action spells still offer the proper check and normal
   resistance/application workflow.
4. Activate a technique and choose an override in the activation dialog.
   The chat card should show the choice, not ask for it again. Posting a
   reference must not spend MP or other resources.
5. Apply a technique to the selected eligible targets, confirm recipient names
   and changes, and check that the appropriate actor's sheet displays the
   effect and its duration. Do not silently apply to unrelated tokens or
   double-charge resources on a repeated card click.
6. Add a named manual modifier, observe its contribution to the effective
   values, disable it, re-enable it, edit its value, and remove it. Confirm
   the base stats and other effects remain intact.
7. Advance combat and rest where relevant. Check expired effects and manual
   effects with no expiry, and confirm Classic layout, Journal and all prior
   actor resource/skill/gear controls remain available.

Use the testing branch for this checklist, not the campaign world. Automated
regression tests exercise rules and rendering contracts; they do not substitute
for the actual Foundry interaction check.
