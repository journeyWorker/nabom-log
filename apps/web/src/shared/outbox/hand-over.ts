/**
 * Puts fields in the draft of a page that is not open yet, so the page opens on them as on a draft of an earlier visit
 * (`usePageDraft`): the line that adds a plan hands the title it was given to the page of the plan (`자세히`). The same
 * record `use-page-draft.ts` writes, under the same key; the page's own `initial` decides whether it is a draft at all.
 */
import { Effect, Result, Schema } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { saveDraft } from "./drafts.ts";
import { pageDraftKey, type DraftFields } from "./page-draft.ts";

export const handOverDraft = <T extends DraftFields>({
  owner,
  page,
  schema,
  value,
}: {
  readonly owner: string;
  readonly page: string;
  readonly schema: Schema.Codec<T, unknown>;
  readonly value: T;
}): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const text = Schema.encodeUnknownResult(Schema.fromJsonString(schema))(value);
      if (Result.isFailure(text)) return;
      yield* tryPromise(() => saveDraft(owner, pageDraftKey(page), text.success)).pipe(
        // failure-policy: a draft is best effort; a store that cannot be reached hands nothing over and the page opens blank
        Effect.catchTag("BrowserOperationError", () => Effect.void),
      );
    }),
  );
