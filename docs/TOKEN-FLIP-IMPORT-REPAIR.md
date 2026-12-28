# Token Flip import compatibility

Token Flip stores a world Actor ID on each face in `prototypeToken.flags.tokenflip.tokenfaces` (and in the corresponding flags on scene Tokens). For a pose-only face, that ID must be the imported actor's own world ID. Normal import or duplication may generate a different ID from the compendium source. Keeping the old ID can crash token flipping or make the token reference an Actor that does not exist in the world.

## Behaviour in CE Testing

- Actor creation/import records the immediate source and remaps explicitly self-referencing faces to the newly assigned Actor ID after creation. Keeping document IDs works too, but is no longer required for self poses. This applies to Characters, NPCs and Monsters.
- New scene tokens receive the corrected self-pose IDs, whether linked or unlinked. The scene token's own data (including `actorLink`, ActorDelta, texture, currently selected pose, and any non-Token Flip flags) remains unchanged.
- The active GM runs an idempotent repair pass on world startup, after migration. Existing imported Actors and scene tokens with demonstrable self-pose identity are repaired. Unmarked legacy prototypes require the originating Actor's matching face ID, image, and own Actor ID. A deliberate transformation to another Actor is not changed. A token already transformed to a real alternative Actor is not reassigned.
- If an already-flipped token has a **missing compendium-source ID** and exactly one world Actor matches its current self pose by provenance, face ID and image, its actor reference can be restored. This runs only for linked tokens or tokens with no ActorDelta. We do not guess when several actors were imported from the same source, when the current face is unknown, or when an orphaned unlinked token retains delta state (which can contain damage, equipment changes and other encounter data). Such ambiguous orphans are logged, not destroyed, replaced or overwritten. A GM can use the corrected Actor to explicitly repair or replace an unresolved token after preserving any encounter-specific state. No console command is needed for ordinary imports.
- World Actor duplication, including duplication of a previously imported actor, uses the immediate predecessor rather than all ancestral IDs. Unrelated, malformed, missing, or intentionally retargeted faces are not treated as self just because they are missing an Actor. Compendium entries are never changed by the runtime.

## Marking authored content

For bestiary and NPC assets with ordinary pose flips, add an explicit marker on the **prototype token** under the canonical system namespace (staging will namespace `sw25-ce` to the test system ID):

```js
actor.prototypeToken.flags["sw25-ce"].tokenFlipSelf = {
  actorId: actor._id,
  faceIds: [/* IDs of each pose-only self face, from tokenflip.tokenfaces */]
};
```

Only list faces whose `actorId` really is the same as the owning Actor. Do not include a face that deliberately transforms into another Actor. If a user retargets a listed pose to a different Actor ID later, the marker is no longer sufficient to treat it as self. The runtime updates the marker to the new world ID and retains the immediate old ID and exact matched face IDs so tokens placed before the prototype repair can also be identified.

## Verification

`node --test tests/token-flip-repair.test.mjs` covers normal imports (including legacy, explicit and pre-create identity), retained IDs, duplication, malformed flags, existing linked/unlinked tokens, known transformations, ambiguous orphan decisions, actual hook callbacks mocked against the documented v14 API, in-place imports and idempotent active-GM world repair. The generated testing adventurers' real source shape is the same four-face array used in the fixture tests. A full interactive Foundry v14 + premium Token Flip module was not run in the development environment.

Suggested live testing in a disposable test world (not the production game):
1. Import a testing adventurer with default Foundry options. Confirm its ID differs from the pack ID. Drag out a token and exercise each face (idle, combat, unconscious and dead). It should never change Actor identity, and existing HP/MP changes should persist.
2. Duplicate that Actor, place the duplicate, and flip both actors. Each remains attached to its own distinct Actor.
3. Repeat with an unlinked NPC/monster token at non-default HP to check its combat state. Add an intentional transformation face to a different Actor and confirm it still transforms normally.
4. Restart into the test world with an already-imported actor and a previously placed token whose legacy faces point to the compendium source. The active-GM notification should report repaired records, and the next restart should make no writes.
5. If an old token has already lost its actor, verify automatic recovery only for a unique proven source; try two imports from one source to ensure ambiguous tokens are left untouched.

Foundry v14 public API references: [Document creation pre-hook](https://foundryvtt.com/api/v14/functions/hookEvents.preCreateDocument.html), [creation completion hook](https://foundryvtt.com/api/v14/functions/hookEvents.createDocument.html), [DocumentStats source UUIDs](https://foundryvtt.com/api/v14/interfaces/foundry.data.types.DocumentStats.html), [TokenDocument baseActor / linked vs synthetic Actor](https://foundryvtt.com/api/v14/classes/foundry.documents.TokenDocument.html), and [ActorDelta data](https://foundryvtt.com/api/v14/interfaces/foundry.documents.types.ActorDeltaData.html).
