/**
 * The words on a list's writing line (`AddLine`, D70), kept on the device as a page's draft is (`usePageDraft`, ADR 0008):
 * the app draws itself again by itself (a new build, the server turning the old one away: D82), and what was left on the
 * line is there after it, as it is after a closed app (QA 2026.12.03-9 P2-3). `line` names the list (`day:2026-12-03`,
 * `someday`); the words go when they are written as a line or wiped off.
 */
import { Schema } from "effect";
import { usePageDraft } from "./use-page-draft.ts";

const LineFields = Schema.Struct({ text: Schema.String });
const EMPTY = { text: "" };

export interface LineDraft {
  /** The list the line is of (`day:2026-12-03`): a line of another list is another line, with its own words. */
  readonly line: string;
  /** The words the device kept for the line, once it has been asked (`""` for none); `undefined` until then. */
  readonly kept: string | undefined;
  /** The words on the line now: kept once the typing rests, and as the page goes. */
  readonly keep: (text: string) => void;
  /** Writes at once what waits (the field is left, a line was written): a page drawn again then has it as it is. */
  readonly flush: () => void;
}

export const useLineDraft = (line: string): LineDraft => {
  const draft = usePageDraft({ page: `line:${line}`, schema: LineFields, initial: EMPTY });
  return {
    line,
    kept: draft.ready ? draft.value.text : undefined,
    keep: (text) => draft.patch({ text }),
    flush: draft.flush,
  };
};
