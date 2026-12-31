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
import { Clock, Effect, Predicate } from "effect";
import { openStoreOf, type NabomDb, type OutboxRow } from "./db.ts";
import { personalKey } from "../auth/personal.ts";
import { nowMillis, randomUuid, runBrowser, tryPromise } from "../runtime/index.ts";

export interface Draft {
  readonly text: string;
  /** The server refused this text: it is kept, not sent again. */
  readonly refused: boolean;
}

/** The texts of a day that save themselves. */
export type DayText = "line" | "diary" | "memo";

/** The key of the draft of a text of a day. */
export const textDraftKey = (kind: DayText, day: string): string => `${kind}:${day}`;

const SESSION_DRAFT = "nabom.draft:";
const sessionKey = (owner: string, key: string): string => personalKey(`draft:${key}`, owner);

const readSessionSnapshot = (storageKey: string): string | null => {
  try {
    return sessionStorage.getItem(storageKey);
  } catch {
    // failure-policy: the device store can still supply a draft when session storage is unavailable.
    return null;
  }
};

const removeSessionSnapshot = (storageKey: string, expected?: string): void => {
  try {
    if (expected === undefined || sessionStorage.getItem(storageKey) === expected)
      sessionStorage.removeItem(storageKey);
  } catch {
    // failure-policy: an unavailable session store must not block IndexedDB draft updates.
  }
};

/** Keep the latest edit when a reload might interrupt the asynchronous device write. */
export const keepSessionDraft = (owner: string, key: string, text: string): void => {
  if (openStoreOf(owner) === undefined) return;
  try {
    // Even identical text may be a newer snapshot if the person edited and then reverted it.
    sessionStorage.setItem(sessionKey(owner, key), `${randomUuid()}\n${text}`);
  } catch {
    // failure-policy: the browser can disable storage; the device write is still attempted.
  }
};

export const forgetSessionDrafts = (): void => {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(SESSION_DRAFT) === true) sessionStorage.removeItem(key);
    }
  } catch {
    // failure-policy: a browser without session storage has no accessible drafts to erase.
  }
};

export const loadDraft = (owner: string, key: string): Promise<Draft | undefined> =>
  runBrowser(
    Effect.gen(function* () {
      const snapshot = readSessionSnapshot(sessionKey(owner, key));
      if (snapshot !== null)
        return { text: snapshot.slice(snapshot.indexOf("\n") + 1), refused: false };
      const store = openStoreOf(owner);
      if (store === undefined) return undefined;
      const row = yield* tryPromise(() => store.drafts.get([owner, key]));
      return row === undefined ? undefined : { text: row.text, refused: row.refused === true };
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );

export const saveDraft = (owner: string, key: string, text: string): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const store = openStoreOf(owner);
      if (store === undefined) return;
      const storageKey = sessionKey(owner, key);
      const snapshot = readSessionSnapshot(storageKey);
      const updatedAt = yield* Clock.currentTimeMillis;
      yield* tryPromise(() => store.drafts.put({ owner, key, text, updatedAt }));
      if (snapshot === null) return;
      // A more recent pagehide can have stored text ahead of this IndexedDB write.
      removeSessionSnapshot(storageKey, snapshot);
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );

export const clearDraft = (owner: string, key: string): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      removeSessionSnapshot(sessionKey(owner, key));
      const store = openStoreOf(owner);
      if (store === undefined) return;
      yield* tryPromise(() => store.drafts.delete([owner, key]));
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );

const TEXT_OPERATIONS: Readonly<Record<string, DayText>> = {
  "days.line": "line",
  "days.diary": "diary",
  "days.memo": "memo",
};

/** The text a write of a day's line or diary carries, and the draft it is kept under; none for any other write. */
export const textOfWrite = (
  row: Pick<OutboxRow, "operation" | "input">,
): { readonly key: string; readonly text: string } | undefined => {
  const kind = Object.hasOwn(TEXT_OPERATIONS, row.operation)
    ? TEXT_OPERATIONS[row.operation]
    : undefined;
  const { input } = row;
  return kind !== undefined &&
    Predicate.hasProperty(input, "id") &&
    typeof input.id === "string" &&
    Predicate.hasProperty(input, "text") &&
    typeof input.text === "string"
    ? { key: textDraftKey(kind, input.id), text: input.text }
    : undefined;
};

/**
 * Keeps the text of a refused write as a draft, inside the transaction of `store` that moves the row to the refused
 * ones. A newer text of the same field (waiting to go, or typed since) is what the person has now: it is not put over.
 */
export const keepRefusedText = (store: NabomDb, row: OutboxRow): Promise<void> => {
  const kept = textOfWrite(row);
  if (kept === undefined) return Promise.resolve();
  return store.outbox
    .where("owner")
    .equals(row.owner)
    .filter((other) => other.seq !== row.seq && textOfWrite(other)?.key === kept.key)
    .count()
    .then((newer) => {
      if (newer > 0) return undefined;
      return store.drafts.get([row.owner, kept.key]).then((existing) => {
        if (existing !== undefined) return undefined;
        return store.drafts
          .put({
            owner: row.owner,
            key: kept.key,
            text: kept.text,
            refused: true,
            updatedAt: nowMillis(),
          })
          .then(() => undefined);
      });
    });
};
