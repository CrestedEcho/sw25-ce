# Companion and summon actor links (testing)
 
The Techniques section now includes class-specific companion groups for Daemonologist, Conjurer, Sorcerer, Rider and Fairy Tamer, as well as a flexible Other group in Edit mode. These are organization aids, not automatic interpretations of the class's summoning, contract, familiar or mount rules.

1. On a character you own, enable Edit mode and drag a visible existing world Actor from the Actors directory into the appropriate group. Only its world Actor UUID is retained; the original creature is never duplicated or modified. Repeated drops do not duplicate the link. A missing/restricted reference can be unlinked in Edit mode.
2. Return to Play mode. Open shows the creature's existing sheet; Preview gives a short public description and level, with expanded stat details for owners. No GM notes, loot, hidden weaknesses or secret HTML are copied. References are resolved fresh and existing groups remain visible if a class is later removed.
3. Summon starts Foundry's native token placement preview on the currently viewed scene. Click a location to confirm; Esc or right-click cancels. The actor's prototype token settings are preserved, including Token Flip flags, texture, actorLink and actor ID. The action creates a token only, never a new Actor. Permission is rechecked before confirmation and immediately before normal Scene token creation. No active scene switching.
4. Direct placement requires ownership of both the character and creature, the normal Foundry role token-create permission, and contextual scene/token authorization. The link does NOT grant ownership. A player with observer access may instead click Request GM, sending a private message requesting placement on that viewed scene and level. An active GM can manually view the scene and choose Place companion; the request author, current actor link and permissions are rechecked. Cancelled requests can be retried. A fulfilled request cannot be replayed via its normal button. GM must separately configure creature ownership if the player should control it.
5. Costs, class prerequisites, combat rules, duration and dismissal remain manual. The link cannot be used to manipulate a restricted actor. Unlink removes the reference only, not the actor or tokens.

## Foundry version and testing

Uses the documented native v14 TokenLayer.placeTokens API (introduced in 14.356), with create:false and preConfirm, then explicitly performs standard scene token creation after one confirmed document is returned and rechecked. This avoids relying on preCommit, which was introduced in 14.361; the previously observed installation was 14.360.

Official documentation: https://foundryvtt.com/api/v14/classes/foundry.canvas.layers.TokenLayer.html and https://foundryvtt.com/releases/14.361.

The automated tests use an in-memory Foundry API mock, exercise the real linking/placement/request controller, and ensure native confirmation and final ownership guards. Real multi-client map placement, permissions, sheet sizing, and the installed Token Flip module require testing in a separate test world. No live world was modified.
