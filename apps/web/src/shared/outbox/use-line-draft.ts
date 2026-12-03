/**
 * The words on a list's writing line (`AddLine`, D70), kept on the device as a page's draft is (`usePageDraft`, ADR 0008):
 * the app draws itself again by itself (a new build, the server turning the old one away: D82), and what was left on the
 * line is there after it, as it is after a closed app (QA 2026.12.03-9 P2-3). `line` names the list (`day:2026-12-03`,
 * `someday`); the words go when they are written as a line or wiped off.
 *
 * The words of every line the device keeps are read before the first screen (`bringLineDraftsAhead`, `startDevice`) and
 * follow what this window types: a line drawn (the page drawn again, another day opened) has its words in the first
 * frame it is drawn in, not one frame after the device answers (QA 2026.12.04-2 P3-5).
 */
import { Result, Schema } from "effect";
import { openStore } from "./db.ts";
import { pageDraftKey } from "./page-draft.ts";
import { usePageDraft } from "./use-page-draft.ts";

const LineFields = Schema.Struct({ text: Schema.String });
const EMPTY = { text: "" };
const decodeLine = Schema.decodeUnknownResult(Schema.fromJsonString(LineFields));
const LINE_KEY = pageDraftKey("line:");

/* the words of the lines of the person whose store is open, by the line's draft key; read once before the first screen */
let ahead: { readonly owner: string; readonly words: Map<string, string> } | undefined;

/** Reads the words of every writing line the open store keeps, for the lines to be drawn with them. */
export const bringLineDraftsAhead = async (): Promise<void> => {
  const open = openStore();
  if (open === undefined) return;
  const rows = await open.store.drafts
    .where("[owner+key]")
    .between([open.owner, LINE_KEY], [open.owner, `${LINE_KEY}\uffff`])
    .toArray();
  const words = new Map<string, string>();
  for (const row of rows) {
    const read = decodeLine(row.text);
    if (Result.isSuccess(read)) words.set(row.key, read.success.text);
  }
  ahead = { owner: open.owner, words };
};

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
  /* read ahead for the person whose store is open: the line's own words, or none */
  const known =
    ahead !== undefined && ahead.owner === openStore()?.owner
      ? (ahead.words.get(key) ?? "")
      : undefined;
  return {
    line,
    kept: draft.ready ? draft.value.text : known,
    keep: (text) => {
      if (ahead !== undefined) ahead.words.set(key, text);
      draft.patch({ text });
    },
    flush: draft.flush,
  };
};
