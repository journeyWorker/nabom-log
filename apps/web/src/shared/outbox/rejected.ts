/**
 * What the person does with a write the server refused. The app never does either on its own (rejected-records): the
 * person deletes it, or sends it again as a new write. Both are done in the person's own store, and only for the person
 * who wrote it: a row of another account is not found, so it can neither be seen nor touched from this one.
 */
import { uuidv7 } from "../lib/ids.ts";
import { deviceStore, type NabomDb, type OutboxRow, type RejectedRow } from "./db.ts";
import { textOfWrite } from "./drafts.ts";
import { noteCleared, noteWaiting } from "./hooks.ts";
import { photoIdOf } from "./photo-line.ts";

/** The writes of `owner` the server refused, as the device has them now. */
export const refusedRows = (owner: string): Promise<RejectedRow[]> =>
  deviceStore(owner).rejected.where("owner").equals(owner).toArray();

/** The text of a refused line or diary is also kept as the person's draft; it goes with the record, and only while it is still that text. */
const dropRefusedDraft = async (store: NabomDb, row: RejectedRow): Promise<void> => {
  const kept = textOfWrite(row);
  if (kept === undefined) return;
  const draft = await store.drafts.get([row.owner, kept.key]);
  if (draft?.refused === true && draft.text === kept.text)
    await store.drafts.delete([row.owner, kept.key]);
};

/** Deletes a refused write of `owner`. False when it is not there or is not theirs; nothing is touched then. */
export const deleteRejected = (owner: string, id: number): Promise<boolean> => {
  const store = deviceStore(owner);
  return store.transaction("rw", store.rejected, store.drafts, store.photos, async () => {
    const row = await store.rejected.get(id);
    if (row === undefined || row.owner !== owner) return false;
    await store.rejected.delete(id);
    await dropRefusedDraft(store, row);
    // the files a refused photo kept go with its record
    const photo = photoIdOf(row);
    if (photo !== undefined) await store.photos.delete(photo);
    return true;
  });
};

/**
 * Sends a refused write again: the same content as a new write, with a new key, at the end of the waiting ones. The
 * server judges it from the start. The refused row goes in the same step the new one comes, so the write is never in
 * neither place and never in both. False when the row is not there or is not `owner`'s.
 */
export const resendRejected = async (owner: string, id: number): Promise<boolean> => {
  const store = deviceStore(owner);
  const sent = await store.transaction(
    "rw",
    store.rejected,
    store.outbox,
    store.drafts,
    async () => {
      const refused = await store.rejected.get(id);
      if (refused === undefined || refused.owner !== owner) return undefined;
      // a photo's attach is not marked as never sent: it was, and one refused as too old may have reached the server before
      const row: OutboxRow = {
        key: uuidv7(),
        owner,
        operation: refused.operation,
        input: refused.input,
        createdAt: Date.now(),
      };
      const seq = (await store.outbox.add(row)) as number;
      await store.rejected.delete(id);
      await dropRefusedDraft(store, refused);
      return { refused, row: { ...row, seq } };
    },
  );
  if (sent === undefined) return false;
  noteCleared(owner, [sent.refused]);
  noteWaiting(sent.row);
  return true;
};
