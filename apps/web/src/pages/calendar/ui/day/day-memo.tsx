import { MEMO_MAX } from "@nabom/domain";
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent } from "react";
import {
  FieldFoot,
  useAutosavedText,
  useDayAsked,
  useRecordActions,
  type DayRecordRead,
} from "~/entities/day-record/index.ts";
import { MemoLinks } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { textDraftKey } from "~/shared/outbox/index.ts";
import { IconPen } from "~/shared/ui/art/index.ts";
import { Button, showToast, Textarea } from "~/shared/ui/index.ts";

/** The pen at the head of the memo's line. */
const PEN = (
  <span
    aria-hidden
    className="flex h-row w-target shrink-0 items-center justify-center text-muted-foreground"
  >
    <IconPen size={20} />
  </span>
);

/** The text and its double, one over the other: the double is as tall as the text, so the field is too, in a browser with no `field-sizing`. */
const LINES = "col-start-1 row-start-1 py-3 text-base wrap-anywhere whitespace-pre-wrap";

/**
 * The day's memo, the last of what is written on the day: one text, not a list, under the line that adds a plan (D153). A
 * day without one has a pen and the word in quiet ink, one line of 48px and no box; a press on it writes there. It has the
 * writing line's one outline while it is written in. It is as tall as its words and grows down, so no row of the day is
 * moved by it. It saves itself like the diary (`useAutosavedText`), on a day ahead too. Emptied and left, it is gone, and
 * the toast gives back what it was when the person began, on its own day, whichever day is open by then.
 */
function MemoField({
  date,
  held,
  online,
}: {
  readonly date: LocalDate;
  readonly held: string | undefined;
  readonly online: boolean;
}) {
  const { writeMemo } = useRecordActions();
  const field = useAutosavedText({
    held,
    max: MEMO_MAX,
    save: (text) => writeMemo(date, text),
    draftKey: textDraftKey("memo", date),
    follows: true,
  });

  /* what the memo was when the focus came: the text is saved as it is erased, so the last one saved is not it */
  const began = useRef<string | undefined>(undefined);
  /* the field as it is drawn now, none once it is gone: the undo writes in it, or straight on the day */
  const shown = useRef<typeof field | undefined>(undefined);
  const writing = useRef(writeMemo);
  useEffect(() => {
    shown.current = field;
    writing.current = writeMemo;
  });
  const left = useRef((): void => {
    const was = began.current ?? "";
    began.current = undefined;
    if (was.trim() === "" || shown.current?.text.trim() !== "") return;
    showToast({
      message: m.day_memo_cleared(),
      action: {
        label: m.common_undo(),
        onClick: () => {
          if (shown.current === undefined) void writing.current(date, was);
          else shown.current.onChange(was);
        },
      },
    });
  });
  /* another day or the other view opened from the field: it goes with no blur */
  useEffect(() => {
    const leave = left.current;
    return () => {
      leave();
      shown.current = undefined;
    };
  }, []);

  return (
    <>
      <div
        ref={field.frame}
        onFocus={() => {
          began.current ??= field.text;
        }}
        onBlur={(event: FocusEvent) => {
          /* blanks are no memo, and leave no empty lines standing */
          if (field.text !== "" && field.text.trim() === "") field.onChange("");
          field.onBlur(event);
          left.current();
        }}
        className="rounded-control focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-selected-outline"
      >
        <label className="flex min-h-row scroll-mb-tabbar cursor-text gap-1 pr-2">
          {PEN}
          <span className="grid min-w-0 flex-1">
            <span aria-hidden className={`invisible ${LINES}`}>
              {/* a line that is only begun is as tall as one with words */}
              {`${field.text}\u200b`}
            </span>
            <Textarea
              rows={1}
              aria-label={m.day_memo_name({ date: formatFullDate(date) })}
              placeholder={m.day_memo_label()}
              value={field.text}
              onChange={(event) => field.onChange(event.target.value)}
              maxLength={MEMO_MAX}
              autoComplete="off"
              className={`h-full min-h-0 field-sizing-fixed overflow-hidden rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:border-0 focus-visible:ring-0 ${LINES}`}
            />
          </span>
        </label>
      </div>
      <div className="pr-2 pl-12">
        <FieldFoot
          kind="memo"
          date={date}
          text={field.text}
          typing={field.typing}
          online={online}
          max={MEMO_MAX}
        />
        <MemoLinks text={field.text} />
      </div>
    </>
  );
}

/** The line that says the memo was not read, as tall as a memo of one line. */
function UnreadMemo({ date, onRetry }: { readonly date: LocalDate; readonly onRetry: () => void }) {
  const asked = useDayAsked(date);
  return (
    <div className="mb-4 flex min-h-row items-center justify-between gap-2">
      <p role="status" className="pl-12 text-label text-muted-foreground">
        {m.day_memo_unread()}
      </p>
      <Button variant="outline" size="touch" pending={asked} onClick={onRetry}>
        {m.common_retry()}
      </Button>
    </div>
  );
}

/**
 * The memo's place under the day's rows. A day whose record is not read has no field: an empty one would say there is no
 * memo, and be written over the one there is. While the first read is on its way the list has the pen alone here, and once
 * the read failed a line says so, which stands while the record is asked for again. Both are as tall as a memo of one line.
 * The memo that comes takes the place of the button that asked for it: the focus it had goes to the memo's box, and not in
 * the field, which would bring the keyboard up. One day's: give it a `key`.
 */
export function DayMemo({
  date,
  record,
  online,
}: {
  readonly date: LocalDate;
  readonly record: DayRecordRead;
  readonly online: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const retried = useRef(false);
  const read = record.status === "success";
  const unread = record.status === "error" || (record.status === "pending" && !online);
  if (unread && !failed) setFailed(true);
  useLayoutEffect(() => {
    if (!read || !retried.current) return;
    retried.current = false;
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true });
  }, [read]);
  let body = <div className="pb-4">{PEN}</div>;
  if (read) body = <MemoField date={date} held={record.record.memo} online={online} />;
  else if (unread || failed)
    body = (
      <UnreadMemo
        date={date}
        onRetry={() => {
          retried.current = true;
          record.refetch();
        }}
      />
    );
  return (
    <div
      ref={box}
      data-slot="day-memo"
      role="group"
      aria-label={m.day_memo_name({ date: formatFullDate(date) })}
      tabIndex={-1}
      className="outline-none"
    >
      {body}
    </div>
  );
}
