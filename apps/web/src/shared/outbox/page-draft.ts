/**
 * What is typed on a page of its own (a form that is not yet a write), kept on the device so going back, a reload or a
 * closed app does not take it (ADR 0008). This file is the whole rule without a screen or a database: the store is
 * handed in, so the rule is tested alone; `use-page-draft.ts` hands it the device's `drafts` table and a viewer.
 *
 * A draft is one record of the page's fields, written as JSON text under the key `page:<page>` of the person who
 * wrote it. It is written once the typing has rested, and again when the page goes. It is not kept while the fields
 * are the same as they were when the page opened (nothing was written), it goes when the page saves or the person
 * drops it, and a text that cannot be read as the page's record is no draft: it is cleared. From the moment something is
 * typed until the device has it, the keeping is one piece of work handed to `hold` (`holdWhile`): a page that is drawn
 * again by itself waits for it, and what was typed is not cut by the reload (D82, code review 2026.12.04-1 arch-041-02).
 */
import { Duration, Effect, Result, Schema } from "effect";
import { afterDelay, runBrowser, tryPromise } from "../runtime/index.ts";
import { reportHandled, STORE_GONE } from "../telemetry/index.ts";

/** The device's rows of a draft: its text, under an owner and a key. */
export interface DraftStore {
  readonly load: (owner: string, key: string) => Promise<{ readonly text: string } | undefined>;
  readonly save: (owner: string, key: string, text: string) => Promise<void>;
  readonly clear: (owner: string, key: string) => Promise<void>;
}

/** The fields of a page: a record whose members the page's schema names. */
export type DraftFields = Readonly<Record<string, unknown>>;

/** How long the typing rests before the draft is written. */
export const PAGE_DRAFT_AFTER_MS = Duration.toMillis(Duration.millis(400));

/** The key of the draft of a page; the `page:` in front keeps it apart from the day's `line:`, `diary:` and `memo:`. */
export const pageDraftKey = (page: string): string => `page:${page}`;

export interface PageDraftKeeper<T extends DraftFields> {
  /** The draft of this page, or none: a text that is not its record, or is the same as `initial`, is cleared. */
  readonly load: (initial: T) => Promise<T | undefined>;
  /** The fields now; written once the typing rests. Fields that are the same as `initial` leave no draft. */
  readonly keep: (value: T, initial: T) => void;
  /** Writes at once what waits (the page is going). */
  readonly flush: () => void;
  /** The draft is finished (saved, or dropped on purpose): clears it, and nothing is written after. */
  readonly drop: () => void;
}

export const createPageDraftKeeper = <T extends DraftFields>({
  store,
  owner,
  page,
  schema,
  delay = PAGE_DRAFT_AFTER_MS,
  hold = () => undefined,
}: {
  readonly store: DraftStore;
  readonly owner: string;
  /** The page's own name, as `routine:<id>`; the key adds `page:`. */
  readonly page: string;
  readonly schema: Schema.Codec<T, unknown>;
  readonly delay?: number;
  /** Takes the keeping, from what is typed until the device has it, as work in flight (`holdWhile`). */
  readonly hold?: (work: Promise<void>) => void;
}): PageDraftKeeper<T> => {
  const key = pageDraftKey(page);
  const text = Schema.fromJsonString(schema);
  const decode = Schema.decodeUnknownResult(text);
  const encode = Schema.encodeUnknownResult(text);
  /* what the device is to hold when the timer runs: a text, `null` for none, `undefined` when nothing waits */
  let waiting: string | null | undefined;
  let cancelTimer: (() => void) | undefined;
  let generation = 0;
  let finished = false;
  /* the end of the work handed to `hold` for what waits and its write: called once the device has it */
  let held: (() => void) | undefined;

  const holding = (): void => {
    if (held !== undefined) return;
    const { promise, resolve } = Promise.withResolvers<void>();
    held = resolve;
    hold(promise);
  };

  /* a draft is best effort: a store that cannot be reached loses the draft, it does not stop the page */
  const settle = (done: Promise<void>): void => {
    const end = held;
    held = undefined;
    // failure-policy: the draft of a page is a convenience; an unreachable device store must not block typing or leaving
    void done.catch(() => undefined).finally(() => end?.());
  };

  const write = (): void => {
    generation += 1;
    cancelTimer?.();
    cancelTimer = undefined;
    if (waiting === undefined) return;
    const next = waiting;
    waiting = undefined;
    settle(next === null ? store.clear(owner, key) : store.save(owner, key, next));
  };

  return {
    load: (initial) =>
      runBrowser(
        Effect.gen(function* () {
          const row = yield* tryPromise(() => store.load(owner, key)).pipe(
            Effect.catchTag("BrowserOperationError", (err) => {
              reportHandled("page-draft", err.cause, STORE_GONE);
              return Effect.succeed(undefined);
            }),
          );
          if (row === undefined) return undefined;
          const read = decode(row.text);
          const same = Result.isSuccess(read) && sameFields(encode(read.success), encode(initial));
          if (Result.isSuccess(read) && !same) return read.success;
          // failure-policy: a draft that is no draft stays on the device until the next one is written over it
          void store.clear(owner, key).catch(() => undefined);
          return undefined;
        }),
      ),
    keep: (value, initial) => {
      if (finished) return;
      const now = encode(value);
      /* fields that cannot be written as the page's record are not kept */
      if (Result.isFailure(now)) return;
      const first = encode(initial);
      waiting = sameFields(now, first) ? null : now.success;
      cancelTimer?.();
      const token = ++generation;
      cancelTimer = afterDelay(Duration.millis(delay), () => {
        if (token === generation) write();
      });
      holding();
    },
    flush: write,
    drop: () => {
      finished = true;
      generation += 1;
      cancelTimer?.();
      cancelTimer = undefined;
      waiting = undefined;
      settle(store.clear(owner, key));
    },
  };
};

const sameFields = (
  left: Result.Result<string, unknown>,
  right: Result.Result<string, unknown>,
): boolean => Result.isSuccess(left) && Result.isSuccess(right) && left.success === right.success;
