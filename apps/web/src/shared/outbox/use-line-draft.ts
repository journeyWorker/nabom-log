/**
 * The words on a list's writing line (`AddLine`, D70), kept on the device as a page's draft is (`usePageDraft`, ADR 0008):
 * the app draws itself again by itself (a new build, the server turning the old one away: D82), and what was left on the
 * line is there after it, as it is after a closed app (QA 2026.12.03-9 P2-3). `line` names the list (`day:2026-12-03`,
 * `someday`); the words go when they are written as a line or wiped off. A line drawn has the words read ahead for it
 * before the device answers (`line-drafts-ahead.ts`).
 */
import { keepLineDraftAhead, LineFields, lineDraftAhead } from "./line-drafts-ahead.ts";
import { pageDraftKey } from "./page-draft.ts";
import { usePageDraft } from "./use-page-draft.ts";

const EMPTY = { text: "" };

export interface LineDraft {
  /** The list the line is of (`day:2026-12-03`): a line of another list is another line, with its own words. */
  readonly line: string;
  /** The words the device kept for the line, once they are known (`""` for none); `undefined` until then. */
  readonly kept: string | undefined;
  /** The words on the line now: kept once the typing rests, and as the page goes. */
  readonly keep: (text: string) => void;
  /** Writes at once what waits (the field is left, a line was written): a page drawn again then has it as it is. */
  readonly flush: () => void;
}

export const useLineDraft = (line: string): LineDraft => {
  const draft = usePageDraft({ page: `line:${line}`, schema: LineFields, initial: EMPTY });
  const key = pageDraftKey(`line:${line}`);
  return {
    line,
    kept: draft.ready ? draft.value.text : lineDraftAhead(key),
    keep: (text) => {
      keepLineDraftAhead(key, text);
      draft.patch({ text });
    },
    flush: draft.flush,
  };
};
