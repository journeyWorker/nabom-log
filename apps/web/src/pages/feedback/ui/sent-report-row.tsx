import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FeedbackState } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { formatShort, todayOf } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import type { ShownReport } from "../model/use-sent-reports.ts";

/**
 * The state is a word with no face behind it, so it cannot be taken for a button: 보냄 and 전달됨 in the quiet
 * colour, 반영됨 in the primary colour.
 */
const STATE = {
  sent: { label: m.feedback_state_sent, tone: "text-muted-foreground" },
  delivered: { label: m.feedback_state_delivered, tone: "text-muted-foreground" },
  done: { label: m.feedback_state_done, tone: "text-primary-text" },
} as const satisfies Record<FeedbackState, { label: Say; tone: string }>;

const WAITING = { label: m.feedback_state_waiting, tone: "text-muted-foreground" } as const;

export function StateLabel({
  state,
  waiting = false,
}: {
  readonly state: FeedbackState;
  /** The report is still on the device: it is on its way, not yet 보냄. */
  readonly waiting?: boolean;
}) {
  const look = waiting ? WAITING : STATE[state];
  return <span className={cx("shrink-0 text-label font-medium", look.tone)}>{look.label()}</span>;
}

/**
 * One report of the list: its kind, its day, the first of what was written (two lines) and its state. When there is
 * more to read than is shown, the row is a button that opens in place to all that this device knows of the words: a
 * report still on the device has all of them, a report the server holds has the first line (the server's list gives
 * no more), whole. A row with nothing more to show is not a button, and has no arrow. A row that is open when its
 * report goes up stays open with the words it had (only its state changes), until it is shut.
 */
export function SentReportRow({ report }: { readonly report: ShownReport }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const preview = useRef<HTMLSpanElement>(null);
  /* what this device knew of the words while the report was on it, kept for a row that is open when the report goes up:
     the server's list has the first line only, so the words stay as long as the row is open and go when it is shut */
  const [known, setKnown] = useState<string | undefined>(report.text);
  const words = report.text ?? (open ? known : undefined);
  const hasMore = words !== undefined && words !== report.firstLine;
  useEffect(() => {
    if (report.text !== undefined) setKnown(report.text);
    else if (!open) setKnown(undefined);
  }, [report.text, open]);

  /* the first line is cut at two lines: measured while it is closed, and again when the screen changes its width */
  useLayoutEffect(() => {
    if (open) return;
    const measure = (): void => {
      const line = preview.current;
      if (line !== null) setCut(line.scrollHeight > line.clientHeight + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, report.firstLine]);

  const head = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="block text-caption text-muted-foreground">
          <span className="font-medium text-foreground">
            {(report.kind === "idea" ? m.feedback_kind_idea : m.feedback_kind_bug)()}
          </span>
          <span className="tabular"> · {formatShort(todayOf(new Date(report.createdAt)))}</span>
        </span>
        {!open && (
          <span ref={preview} className="line-clamp-2 block break-words text-body">
            {report.firstLine}
          </span>
        )}
      </span>
      <StateLabel state={report.state} waiting={report.waiting === true} />
    </>
  );
  const expandable = hasMore || cut || open;
  return (
    <li className="border-b border-border">
      {expandable ? (
        <Pressable
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-row w-full items-center gap-3 rounded-none py-3 text-left"
        >
          {head}
          {/* says what pressing it does: 보기 shut, 접기 open */}
          <span className="shrink-0 text-muted-foreground">
            <span className="text-label text-primary-text">
              {open ? m.common_fold() : m.common_show()}
            </span>
          </span>
        </Pressable>
      ) : (
        <div className="flex min-h-row items-center gap-3 py-3">{head}</div>
      )}
      {/* all this device knows of the words: the same 100ms fold a routine's list closes with */}
      <Collapse show={open}>
        <p className="whitespace-pre-wrap break-words pb-3 text-body">
          {words ?? report.firstLine}
        </p>
      </Collapse>
    </li>
  );
}
