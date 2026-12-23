/**
 * What is said under a text field of a day, from the device's own tables: the text was refused (and is still the text
 * of the field), the text waits to go while there is no connection, the text was just saved. The line and the diary
 * say the same things, each its own.
 */
import { useEffect, useRef, useState } from "react";
import { useViewer } from "~/shared/auth/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  textDraftKey,
  textOfWrite,
  usePendingRows,
  useRefusalsAt,
  useSettlingRows,
  type DayText,
} from "~/shared/outbox/index.ts";

/** How long `저장했어요` stays under the field. */
export const SAVED_MS = 2000;

export interface FieldNote {
  /** What is true of the text now, one line: refused, or not sent yet. */
  readonly note: { readonly tone: "refused" | "unsent"; readonly message: string } | undefined;
  /** The server has just applied a write of this field. */
  readonly saved: boolean;
}

export const useFieldNote = ({
  kind,
  date,
  text,
  typing,
  online,
}: {
  readonly kind: DayText;
  readonly date: LocalDate;
  readonly text: string;
  readonly typing: boolean;
  readonly online: boolean;
}): FieldNote => {
  const owner = useViewer().data?.id;
  const key = textDraftKey(kind, date);
  const refused = useRefusalsAt(owner, kind, date, text)[0];
  const pending = usePendingRows(owner);
  const settling = useSettlingRows(owner);
  const waiting = typing || pending.some((row) => textOfWrite(row)?.key === key);
  const applied = settling.findLast((row) => textOfWrite(row)?.key === key)?.key;

  const [saved, setSaved] = useState(false);
  const seen = useRef(applied);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (applied === undefined || applied === seen.current) return;
    seen.current = applied;
    setSaved(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaved(false), SAVED_MS);
  }, [applied]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (refused !== undefined) return { note: { tone: "refused", message: refused }, saved };
  if (waiting && !online) return { note: { tone: "unsent", message: m.record_unsent() }, saved };
  return { note: undefined, saved };
};
