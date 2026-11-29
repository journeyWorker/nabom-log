import { useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock, type ClockTime } from "~/shared/lib/clock.ts";
import { formatShort, formatShortWeekday } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  DraftNote,
  ListRow,
  LocalWait,
  PageShell,
  Segmented,
  showToast,
  TextField,
  TimePickerSheet,
  usePageBack,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { WriteEventFields } from "../model/drafts.ts";
import {
  isRepeat,
  isStretch,
  REPEATS,
  rruleOf,
  type Days,
  type Repeat,
} from "../model/write-event.ts";

const REPEAT_NAMES: Readonly<Record<Repeat, () => string>> = {
  none: m.someday_repeat_none,
  yearly: m.someday_repeat_yearly,
  monthly: m.someday_repeat_monthly,
  weekly: m.someday_repeat_weekly,
  daily: m.someday_repeat_daily,
};

/** The time a sheet opens on when none is chosen yet. */
const FIRST_TIME: ClockTime = "09:00";

/**
 * `이벤트 적기` (`/someday/write/event`): a title, the days in the calendar (one, or a stretch from the first press to the
 * second), how it repeats (one day only) and a time (one day only; none is all day), and `적기`. Days that have passed
 * are pressed too. `?title=` is a title already typed on the 이벤트 group's last line.
 */
export function EventWritePage() {
  return (
    <PageShell title={m.someday_write_event()} fallback={{ to: "/someday" }}>
      <EventForm />
    </PageShell>
  );
}

function EventForm() {
  const { add, addSeries } = useScheduleActions();
  const leave = usePageBack();
  const { title: given } = useSearch({ strict: false }) as { title?: string };
  /* what is typed is kept on the device until the event is made: back, a reload or a fold does not take it */
  const draft = usePageDraft({
    page: "write-event",
    schema: WriteEventFields,
    initial: { title: "", from: "", to: "", repeat: "none", start: "", end: "" },
  });
  const [waiting, setWaiting] = useState(false);
  const [picking, setPicking] = useState<"start" | "end" | undefined>(undefined);
  /* a title typed in the group's line is the title, over a draft of an earlier visit: once, when the form is there */
  const handed = useRef(false);
  useEffect(() => {
    if (!draft.ready || handed.current || given === undefined) return;
    handed.current = true;
    draft.patch({ title: given });
  }, [draft, given]);
  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  const { title, from, to, start, end } = draft.value;
  const repeat: Repeat = isRepeat(draft.value.repeat) ? draft.value.repeat : "none";
  const days: Days | undefined = from === "" ? undefined : { from, ...(to === "" ? {} : { to }) };
  const stretch = isStretch(days);
  const trimmed = title.trim();
  const ready = trimmed !== "" && days !== undefined;

  const make = async (): Promise<void> => {
    if (days === undefined || waiting) return;
    if (trimmed === "") return;
    setWaiting(true);
    const timed =
      start === ""
        ? undefined
        : ({ kind: "timed", start, ...(end === "" ? {} : { end }) } as const);
    let kept: boolean;
    if (stretch) {
      kept = await add({
        title: trimmed,
        category: "anniversary",
        on: days.from,
        when: { kind: "span", to: days.to },
      });
    } else if (repeat !== "none") {
      kept = await addSeries({
        title: trimmed,
        category: "anniversary",
        start: days.from,
        rrule: rruleOf(repeat, days.from),
        ...(timed === undefined ? {} : { when: timed }),
      });
    } else {
      kept = await add({
        title: trimmed,
        category: "anniversary",
        on: days.from,
        ...(timed === undefined ? {} : { when: timed }),
      });
    }
    setWaiting(false);
    if (!kept) return;
    draft.discard();
    const when = stretch
      ? m.someday_event_span({ from: formatShort(days.from), to: formatShort(days.to) })
      : formatShortWeekday(days.from);
    showToast({
      message: m.someday_wrote_toast({
        when: repeat === "none" || stretch ? when : `${REPEAT_NAMES[repeat]()} ${when}`,
      }),
    });
    leave();
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void make();
      }}
      className="flex flex-col gap-4"
    >
      <TextField
        label={m.someday_title_label()}
        note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
        value={title}
        onValueChange={(next) => draft.patch({ title: next })}
        maxLength={100}
        autoFocus={given === undefined}
      />
      <div className="flex flex-col gap-2">
        <span className="text-label font-medium">{m.someday_write_repeat()}</span>
        <Segmented
          aria-label={m.someday_write_repeat()}
          options={REPEATS.map((value) => ({ value, label: REPEAT_NAMES[value]() }))}
          value={stretch ? "none" : repeat}
          disabled={stretch}
          onValueChange={(next) => draft.patch({ repeat: next })}
        />
      </div>
      <div className="flex flex-col overflow-hidden rounded-group bg-tile">
        <ListRow
          aria-label={`${m.someday_write_time()} ${start === "" ? m.someday_write_all_day() : formatClock(start)}`}
          title={m.someday_write_time()}
          trailing={start === "" ? m.someday_write_all_day() : formatClock(start)}
          disabled={stretch}
          onClick={() => setPicking("start")}
        />
        {start !== "" && !stretch && (
          <ListRow
            aria-label={`${m.someday_write_time_end()} ${end === "" ? m.someday_write_time_unset() : formatClock(end)}`}
            title={m.someday_write_time_end()}
            trailing={end === "" ? m.someday_write_time_unset() : formatClock(end)}
            className="pl-8"
            onClick={() => setPicking("end")}
          />
        )}
      </div>
      <DayCalendar
        mode="range"
        selected={days}
        onChange={(next) => draft.patch({ from: next.from, to: next.to ?? "" })}
      />
      {/* what is missing is said in a line whose place is held, so 적기 and what is under it do not move when it goes */}
      <p role="status" className="h-5 text-center text-label text-muted-foreground">
        {trimmed === ""
          ? m.errors_title_required()
          : days === undefined
            ? m.someday_write_pick_day()
            : ""}
      </p>
      <Button type="submit" size="primary" pending={waiting} disabled={!ready}>
        {m.someday_write_make()}
      </Button>
      <TimePickerSheet
        open={picking === "start"}
        onOpenChange={(open) => !open && setPicking(undefined)}
        title={m.someday_write_time_start()}
        value={start === "" ? FIRST_TIME : start}
        clearLabel={m.someday_write_time_clear()}
        onDone={(time) => {
          draft.patch({ start: time, ...(end !== "" && end <= time ? { end: "" } : {}) });
          setPicking(undefined);
        }}
        onClear={() => {
          draft.patch({ start: "", end: "" });
          setPicking(undefined);
        }}
      />
      <TimePickerSheet
        open={picking === "end"}
        onOpenChange={(open) => !open && setPicking(undefined)}
        title={m.someday_write_time_end()}
        value={end === "" ? anHourAfter(start === "" ? FIRST_TIME : start) : end}
        clearLabel={m.someday_write_time_end_clear()}
        onDone={(time) => {
          draft.patch({ end: time > start ? time : "" });
          setPicking(undefined);
        }}
        onClear={() => {
          draft.patch({ end: "" });
          setPicking(undefined);
        }}
      />
    </form>
  );
}
