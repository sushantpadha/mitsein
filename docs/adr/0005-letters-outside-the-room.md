# Letters live outside the Room, and the database holds them shut

Every Member can read all of `rooms/$room`, and a read granted on a parent can't be taken back below it. So Letters are at `letters/$room/$reader`, in two halves:

- `envelopes/$id` = `{ from, sentAt, opensAt }`, read by the reader.
- `bodies/$id` = `{ text, item? }`, read by the reader once the envelope's `opensAt` is at or before the server's `now`.

Nothing above either grants a read. The two halves are written in one update and deleted in one update, and neither can be changed, so the `opensAt` a body is held shut with is the one it was sent with. Only the reader deletes a Letter. The reader can't send to themself. `.validate` doesn't run on a delete, so what guards deletion is in `.write`.

## Consequences

- A client can't watch a body: the database cancels a refused listener for good. It fetches one when the Member opens the Letter.
- The rules hold `opensAt` to between four hours and three days away. That it is 06:00 on the reader's clock is the sending client's work (ADR-0004).
- An enclosed Pantry item must be one leaving the Pantry in that write, field for field. It is a keepsake: it never goes back to the Pantry.
- A Letter's id is always fresh. Giving it the item's id would let one item go in only one Letter, but the reader watches the Pantry and would know what is coming. Accepted instead: a hand-made write can put one item in several Letters at once (ADR-0004).
- A reader who sees an item leave the Pantry at the moment a Letter appears can guess. The Pantry is shared, so this stays.
- Rules judge a delete by what is left, not by what was named. A reader could name a body's parts one by one and learn from a refusal whether an item is there. So the app gives each body a child with a random name (`seal-…`), which the reader can't name before it opens, and only deleting the body whole works. A sender whose client leaves it out gives up only that one bit about their own Letter.
- Leaving deletes the reader's branch in the same update, and the last Member out deletes the Room's whole branch with the Room. A build from before Letters would leave a branch behind, which nobody else can read.
- Like Pair Chats, this keeps Members out of each other's words, not the project's owner: the Firebase console shows everything.
