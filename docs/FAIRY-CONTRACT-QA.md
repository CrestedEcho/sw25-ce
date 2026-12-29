# Fairy Tamer daily contracts (testing)

The tracker replaces six independent toggle switches with an explicit daily draft and active selection on both regular and compact character sheets. A player can plan a new selection without changing the active contract, then manually confirm renewal at sunrise (6 a.m.) or a GM-approved correction. A world-time sunrise indicator is advisory only; it never expires spells, automatically renews a contract or changes HP/MP.

## Rules and limitations

Magus Arts pp.135–137:

- Standard four-element pattern is available at all Fairy Tamer levels 1–15; typed rank equals class level.
- Focused three-element pattern and six-element all-systems pattern are available from level 3. The exact rank chart is encoded, including the level-15 three-element footnote: four elements provide the same maximum rank, so there is no advantage to focusing on three.
- Basic magic uses class level; typed magic requires its selected element and the selected pattern's typed rank; special magic requires all six and uses the separate special rank cap.
- At each sunrise choose the legal number of systems; a contract requires one own equipped gem for each selected element. The grade table is priced by level (50–400G per gem; level ranges 1–2 through 15), separate from the spell's typed rank chart. The focused case where rank exceeds the class-level gem tier is called out for GM review rather than inventing an extra gem prerequisite.
- A Gem Case holds four separately purchased gems; Ornate Jewelry holds six, requires Fairy Tamer level 3 and costs 200G + 20 reputation before gems (Epic Treasury p.118). A gem cannot count twice. Individual accessories are manual assignments, one unique gem per element. Native equipped accessory records are checked if available; most existing generic inventory records lack native equipment, color and tier metadata.

Gem confirmation explicitly records the player's determination that their own purchased, graded gem is equipped in the selected holder. Generic item possession, price or quantity alone never proves a color, purchase tier or equipped state. Native typed/graded quantities are honored, and higher declarations cannot inflate a known lower grade. No purchase, currency deduction or equipment migration is performed by the tracker. The two testing roster Fairy Tamers have explicit purchased tier records and manual confirmation of their existing Ornate Jewelry; no live actors are changed.

The selected elements, rank limits, owned loadout and active contract are checked before the MP window and checked again immediately before payment. Even unavailable spells remain visible and may be posted free for reference. GM override requires an explicit confirmation for that single cast, labels the cost card, and does not change the actor's underlying contract or payment cost. The basic/typed/special gating applies to PCs; the stat-block spell workflow remains independent. This pass does not automate the choice of a particular summoned fairy or its multi-type eligibility inside a custom/summoning picker; the contract table governs casting and existing GM adjudication governs the summoned creature.

## Verification

Run:

    SW25_FAIRY_FIXTURES=/path/to/content/_source/sw-test-adventurers node --test tests/fairy-contract.test.mjs

This uses the actual level 5 Iris Fernsong and level 10 Sylva Gemvoice fixture documents (the content commit updates these fixtures). Tests cover rank chart at all levels, invalid contracts, draft and renewal behavior, gem quantities/known grades and holder capacity, native equipment, special rank restrictions, and spell-flow entrypoints with the real cast function and simulated Foundry dialogs: blocked cast has no MP window, free Post, valid payment, GM override, and concurrent contract change while the MP window is open.

For responsive visual check render the actual contract and spell list Handlebars partials with the Iris fixture and prepared model through the normal CSS. Browser checks at 1180, 760, 460 px verified six element cards, all 40 owned spell rows, no horizontal scrolling or overflowing cells. Preview is a local render with module icon paths unresolved, not a live Foundry session.
