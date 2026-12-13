# Members may fill each other's drinks, but never lower them

Until v3 the rules let a Member write only their own Mug, and a test checked that nobody could Refill another Member's Mug. Feature B4 lets a Member fill someone else's Mug or Water Bottle as a Physical Action. So we changed the rules: any Member of the Room may set another Member's `mugs/$uid/level` or `bottles/$uid/level` to FULL, and may write nothing else there. Only the owner can lower a level, one sip at a time. There is no rate limit, because the worst a Member can do with this is keep someone's drink full.

## Consequences

- The old test "nobody can Refill another Member's Mug" becomes "nobody can lower another Member's level". A new test checks that a fill to FULL is allowed.
- A fill is written in the same multi-path update as its `type: "physical"` event, so the Inbox line and the level change land together.
- Filling is allowed while the receiver is Offline. A Kiss or Hug is not.
- A fill works even when the receiver has no drink record yet, as in Rooms made before v2 added the Water Bottle. The receiver only has to be a Member.
