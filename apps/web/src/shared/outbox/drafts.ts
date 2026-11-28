/**
 * What a person is typing, kept on the device at every pause so an app that is closed without warning still has it
 * (ADR 0008). A draft is under the person who wrote it: another account on the same device never reads it.
 *
 * A text the server refused (the line and the diary of a day) is put here too, marked `refused`, so what the person
 * wrote is still on the device when the day is opened again; nothing sends it until they change it.
 *
 * A draft is best effort and goes with the person: one is written as a page closes or a timer runs out, which can be
 * after the sign-out or the server's 403 took the person's store. Nobody is left to keep it for, and nothing here makes
 * their store again (`openStoreOf` has none for them).
 */
import { openStoreOf, type NabomDb, type OutboxRow } from "./db.ts";

export interface Draft {
  readonly text: string;
  /** The server refused this text: it is kept, not sent again. */
  readonly refused: boolean;
}

/** The key of the draft of a day's line or diary. */
export const textDraftKey = (kind: "line" | "diary", day: string): string => `${kind}:${day}`;

export const loadDraft = async (owner: string, key: string): Promise<Draft | undefined> => {
  const row = await openStoreOf(owner)?.drafts.get([owner, key]);
  return row === undefined ? undefined : { text: row.text, refused: row.refused === true };
};

export const saveDraft = async (owner: string, key: string, text: string): Promise<void> => {
  await openStoreOf(owner)?.drafts.put({ owner, key, text, updatedAt: Date.now() });
};

export const clearDraft = async (owner: string, key: string): Promise<void> => {
  await openStoreOf(owner)?.drafts.delete([owner, key]);
};

const TEXT_OPERATIONS: Readonly<Record<string, "line" | "diary">> = {
  "days.line": "line",
  "days.diary": "diary",
};

/** The text a write of a day's line or diary carries, and the draft it is kept under; none for any other write. */
export const textOfWrite = (
  row: Pick<OutboxRow, "operation" | "input">,
): { readonly key: string; readonly text: string } | undefined => {
  const kind = Object.hasOwn(TEXT_OPERATIONS, row.operation)
    ? TEXT_OPERATIONS[row.operation]
    : undefined;
  const input = row.input as { readonly id?: unknown; readonly text?: unknown };
  return kind !== undefined && typeof input.id === "string" && typeof input.text === "string"
    ? { key: textDraftKey(kind, input.id), text: input.text }
    : undefined;
};

/**
 * Keeps the text of a refused write as a draft, inside the transaction of `store` that moves the row to the refused
 * ones. A newer text of the same field (waiting to go, or typed since) is what the person has now: it is not put over.
 */
export const keepRefusedText = async (store: NabomDb, row: OutboxRow): Promise<void> => {
  const kept = textOfWrite(row);
  if (kept === undefined) return;
  const newer = await store.outbox
    .where("owner")
    .equals(row.owner)
    .filter((other) => other.seq !== row.seq && textOfWrite(other)?.key === kept.key)
    .count();
  if (newer > 0 || (await store.drafts.get([row.owner, kept.key])) !== undefined) return;
  await store.drafts.put({
    owner: row.owner,
    key: kept.key,
    text: kept.text,
    refused: true,
    updatedAt: Date.now(),
  });
};
