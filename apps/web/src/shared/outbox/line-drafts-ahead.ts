/**
 * The words of every writing line the device keeps for the person whose store is open, read before the first screen
 * (`bringLineDraftsAhead`, `startDevice`) and following what the device answers this window for a line and what is typed
 * on it after: a line drawn (the page drawn again, another day opened) has its words in the first frame it is drawn in,
 * not one frame after the device answers (QA 2026.12.04-2 P3-5). They are that person's only (code review 2026.12.04-3
 * arch-043-01): read for the store that is open, never given or kept for another, and let go of with the rest of what is
 * drawn of the person (`forgetLineDraftsAhead`, `forget.ts`). Another window may write on a line, write its words as a
 * line or wipe them off after they were read: a line with no words read ahead waits for the device, and words read ahead
 * give way to the device's answer (`AddLine`), which is what is read ahead after it (code review 2026.12.04-4 arch-044-01).
 */
import { Effect, Result, Schema } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { openStore } from "./db.ts";
import { pageDraftKey } from "./page-draft.ts";

export const LineFields = Schema.Struct({ text: Schema.String });
const decodeLine = Schema.decodeUnknownResult(Schema.fromJsonString(LineFields));
const LINE_KEY = pageDraftKey("line:");

/* by the line's draft key, the words that are not empty */
let ahead: { readonly owner: string; readonly words: Map<string, string> } | undefined;

/** The words read ahead, when they are of the person whose store is open now; none for anybody else. */
const aheadOfOpen = (): Map<string, string> | undefined =>
  ahead !== undefined && ahead.owner === openStore()?.owner ? ahead.words : undefined;

/**
 * Reads the words of every writing line the open store keeps. A store that cannot be read for them leaves none read
 * ahead: the lines take their words as the device answers each, and the opening of the app does not stop for it.
 */
export const bringLineDraftsAhead = (): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const open = openStore();
      if (open === undefined) return;
      const rows = yield* tryPromise(() =>
        open.store.drafts
          .where("[owner+key]")
          .between([open.owner, LINE_KEY], [open.owner, `${LINE_KEY}\uffff`])
          .toArray(),
      );
      const words = new Map<string, string>();
      for (const row of rows) {
        const read = decodeLine(row.text);
        if (Result.isSuccess(read) && read.success.text !== "")
          words.set(row.key, read.success.text);
      }
      ahead = { owner: open.owner, words };
    }).pipe(
      // failure-policy: the words read ahead save a frame; without them each line is filled as the device answers it
      Effect.catchTag("BrowserOperationError", () => Effect.void),
    ),
  );

/** Lets go of the words read ahead: the person signed out, their session ended, or another account is signed in. */
export const forgetLineDraftsAhead = (): void => {
  ahead = undefined;
};

/** The words read ahead for the line whose draft key is `key`; none when there are none, or none of the open person's. */
export const lineDraftAhead = (key: string): string | undefined => aheadOfOpen()?.get(key);

/** The line whose draft key is `key` has `text` on it now, as the device answered this window or as typed after it. */
export const keepLineDraftAhead = (key: string, text: string): void => {
  const words = aheadOfOpen();
  if (text === "") words?.delete(key);
  else words?.set(key, text);
};
