# Security rules enforce privacy and shape, not fair play

The Garden and what follows it (crops, the Pantry, fish, trades) are a game played through a database that each Member's own client writes to. With no server (ADR-0001), the security rules are the only check. So they enforce membership, ownership, privacy, shape and size, and that of two racing writes only one lands. They don't enforce fair play: a Member could forge a fish, harvest a crop that isn't ripe, or plant one as if it were old. A Room is at most four people who know each other, and full enforcement would need a server.

## Consequences

- Growth and ripeness are worked out in the client, from the Room's Focus total, waterings and the weather. The rules never see them.
- The Pantry's cap of 60 is held by the client only, since rules can't count children.
- The rules still refuse what would damage someone else's things: planting over a crop, one harvest making two items, an item used twice.
- Where a check is cheap, the rules make it anyway: a new crop starts at the Room's Focus total, and a watering adds no more than its step. So the boost steps tuned in `?edit` must be copied to `database.rules.json` too.
- A watering needs a later day than the crop's last one, and can't be wiped. The rules can't tell what today is, so a forger who names future days can still water any number of times. That is accepted.
