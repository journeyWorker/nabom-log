/**
 * What the person does with a write the server refused. The app never does either on its own (rejected-records): the
 * person deletes it, or sends it again as a new write. Both are done in the person's own store, and only for the person
 * who wrote it: a row of another account is not found, so it can neither be seen nor touched from this one.
 */
import { Clock, Effect } from "effect";
import { uuidv7 } from "../lib/ids.ts";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { deviceStore, type NabomDb, type OutboxRow, type RejectedRow } from "./db.ts";
import { textOfWrite } from "./drafts.ts";
import { noteCleared, noteWaiting } from "./hooks.ts";
import { photoIdOf } from "./photo-line.ts";

/** The writes of `owner` the server refused, as the device has them now. */
export const refusedRows = (owner: string): Promise<RejectedRow[]> =>
  deviceStore(owner).rejected.where("owner").equals(owner).toArray();

/** The text of a refused line or diary is also kept as the person's draft; it goes with the record, and only while it is still that text. */
const dropRefusedDraft = (store: NabomDb, row: RejectedRow): Promise<void> => {
  const kept = textOfWrite(row);
  if (kept === undefined) return Promise.resolve();
  return store.drafts.get([row.owner, kept.key]).then((draft) => {
    if (draft?.refused === true && draft.text === kept.text)
      return store.drafts.delete([row.owner, kept.key]);
    return undefined;
  });
};

/** Deletes a refused write of `owner`. False when it is not there or is not theirs; nothing is touched then. */
export const deleteRejected = (owner: string, id: number): Promise<boolean> => {
  const store = deviceStore(owner);
  return store.transaction("rw", store.rejected, store.drafts, store.photos, () =>
    store.rejected.get(id).then((row) => {
      if (row === undefined || row.owner !== owner) return false;
      const photo = photoIdOf(row);
      return store.rejected
        .delete(id)
        .then(() => dropRefusedDraft(store, row))
        .then(() => (photo === undefined ? undefined : store.photos.delete(photo)))
        .then(() => true);
    }),
  );
};

/**
 * Sends a refused write again: the same content as a new write, with a new key, at the end of the waiting ones. The
 * server judges it from the start. The refused row goes in the same step the new one comes, so the write is never in
 * neither place and never in both. False when the row is not there or is not `owner`'s.
 */
export const resendRejected = (owner: string, id: number): Promise<boolean> =>
  runBrowser(
    Effect.gen(function* () {
      const store = deviceStore(owner);
      const createdAt = yield* Clock.currentTimeMillis;
      const sent = yield* tryPromise(() =>
        store.transaction("rw", store.rejected, store.outbox, store.drafts, () =>
          store.rejected.get(id).then((refused) => {
            if (refused === undefined || refused.owner !== owner) return undefined;
            // a photo's attach is not marked as never sent: it was, and one refused as too old may have reached the server before
            const row: OutboxRow = {
              key: uuidv7(),
              owner,
              operation: refused.operation,
              input: refused.input,
              createdAt,
            };
            return store.outbox.add(row).then((seq) =>
              store.rejected
                .delete(id)
                .then(() => dropRefusedDraft(store, refused))
                .then(() => ({ refused, row: { ...row, seq } })),
            );
          }),
        ),
      );
      if (sent === undefined) return false;
      noteCleared(owner, [sent.refused]);
      noteWaiting(sent.row);
      return true;
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );
