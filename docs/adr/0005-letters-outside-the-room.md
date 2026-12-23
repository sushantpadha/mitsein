# Letters live outside the Room, and the database holds them shut

Every Member can read all of `rooms/$room`, and a read granted on a parent can't be taken back below it. So Letters are at `letters/$room/$reader`, in two halves:

- `envelopes/$id` = `{ from, sentAt, opensAt }`, read by the reader.
- `bodies/$id` = `{ text, item? }`, read by the reader once the envelope's `opensAt` is at or before the server's `now`.

Nothing above either grants a read. The two halves are written in one update and deleted in one update, and neither can be changed, so the `opensAt` a body is held shut with is the one it was sent with. Only the reader deletes a Letter. The reader can't send to themself. `.validate` doesn't run on a delete, so what guards deletion is in `.write`.

## Consequences

- A client can't watch a body: the database cancels a refused listener for good. It fetches one when the Member opens the Letter.
- The rules hold `opensAt` to between four hours and three days away. That it is 06:00 on the reader's clock is the sending client's work (ADR-0004).
- An enclosed Pantry item must be the one leaving the Pantry in that write, field for field, and the Letter takes its id, which keeps it out of a second Letter. It is a keepsake: it never goes back to the Pantry.
- Leaving deletes the reader's branch in the same update, and the last Member out deletes the Room's whole branch with the Room. A build from before Letters would leave a branch behind, which nobody else can read.
- Like Pair Chats, this keeps Members out of each other's words, not the project's owner: the Firebase console shows everything.
