import { useSearch } from "@tanstack/react-router";
import { Effect } from "effect";
import { useId, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock, type ClockTime } from "~/shared/lib/clock.ts";
import { formatShortWeekday } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  Button,
  DraftNote,
  Item,
  LocalWait,
  MissingLine,
  PageFoot,
  PageShell,
  Segmented,
  showToast,
  TextField,
  TimePickerSheet,
  useLeaveAsk,
} from "~/shared/ui/index.ts";
import { Fade, Collapse } from "~/shared/ui/motion/index.ts";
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

/** `12/3 수 ~ 12/5 금`: a stretch of days written out. */
const daysLine = (days: Required<Days>): string =>
  m.someday_write_days_span({
    from: formatShortWeekday(days.from),
    to: formatShortWeekday(days.to),
  });

/** The time a sheet opens on when none is chosen yet. */
const FIRST_TIME: ClockTime = "09:00";

/**
 * `이벤트 적기` (`/someday/write/event`): a title, how it repeats (one day only) and a time (one day only; none is all
 * day), the days in the calendar (one, or a stretch from the first press to the second) with the days chosen written
 * above it, and in the bar fixed at the foot `적기`, which is faded and takes no press while the title or the day is
 * missing, a line over it saying which. Days that have passed are pressed too. `?title=` is a title already typed on
 * the 다가오는 날 group's last line. The line after it is made says the day and takes it back (`되돌리기`).
 */
export function EventWritePage() {
  return (
    <PageShell title={m.someday_write_event()} fallback={{ to: "/someday" }} foot>
      <EventForm />
    </PageShell>
  );
}

function EventForm() {
  const { add, addSeries, remove, removeSeries } = useScheduleActions();
  const formId = useId();
  const { title: given } = useSearch({ strict: false });
  /* what is typed is kept on the device until the event is made: back, a reload or a fold does not take it, and leaving with it asks first; a title typed in the group's line is the title, over a draft of an earlier visit */
  const draft = usePageDraft({
    page: "write-event",
    schema: WriteEventFields,
    initial: { title: "", from: "", to: "", repeat: "none", start: "", end: "" },
    handed: given === undefined ? undefined : { title: given },
  });
  const [waiting, setWaiting] = useState(false);
  const [picking, setPicking] = useState<"start" | "end" | undefined>(undefined);
  const typed = draft.value;
  const { leave, ask } = useLeaveAsk({
    changed:
      draft.ready &&
      (typed.title !== (given ?? "") ||
        typed.from !== "" ||
        typed.repeat !== "none" ||
        typed.start !== ""),
  });
  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    const { title, from, to, start, end } = draft.value;
    const repeat: Repeat = isRepeat(draft.value.repeat) ? draft.value.repeat : "none";
    const days: Days | undefined = from === "" ? undefined : { from, ...(to === "" ? {} : { to }) };
    const stretch = isStretch(days);
    const trimmed = title.trim();
    const ready = trimmed !== "" && days !== undefined;

    const make = (): Promise<void> =>
      runBrowser(
        Effect.gen(function* () {
          if (days === undefined || waiting) return;
          if (trimmed === "") return;
          setWaiting(true);
          const timed =
            start === ""
              ? undefined
              : ({ kind: "timed", start, ...(end === "" ? {} : { end }) } as const);
          let kept: boolean;
          /* the id is the screen's own, so the line after the write can take it back */
          const id = newId(repeat !== "none" && !stretch ? "ser" : "itm");
          if (stretch) {
            kept = yield* tryPromise(() =>
              add({
                id,
                title: trimmed,
                category: "anniversary",
                on: days.from,
                when: { kind: "span", to: days.to },
              }),
            );
          } else if (repeat !== "none") {
            kept = yield* tryPromise(() =>
              addSeries({
                id,
                title: trimmed,
                category: "anniversary",
                start: days.from,
                rrule: rruleOf(repeat, days.from),
                ...(timed === undefined ? {} : { when: timed }),
              }),
            );
          } else {
            kept = yield* tryPromise(() =>
              add({
                id,
                title: trimmed,
                category: "anniversary",
                on: days.from,
                ...(timed === undefined ? {} : { when: timed }),
              }),
            );
          }
          setWaiting(false);
          if (!kept) return;
          draft.discard();
          const when = stretch ? daysLine(days) : formatShortWeekday(days.from);
          const series = repeat !== "none" && !stretch;
          showToast({
            message: m.someday_wrote_toast({
              when: series ? `${REPEAT_NAMES[repeat]()} ${when}` : when,
            }),
            action: {
              label: m.common_undo(),
              onClick: () => void (series ? removeSeries(id, "all") : remove(id)),
            },
          });
          leave();
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      );

    body = (
      <form
        noValidate
        id={formId}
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
          <Item
            aria-label={`${m.someday_write_time()} ${start === "" ? m.someday_write_all_day() : formatClock(start)}`}
            title={m.someday_write_time()}
            actions={start === "" ? m.someday_write_all_day() : formatClock(start)}
            disabled={stretch}
            onClick={() => setPicking("start")}
          />
          {start !== "" && !stretch && (
            <Item
              aria-label={`${m.someday_write_time_end()} ${end === "" ? m.someday_write_time_unset() : formatClock(end)}`}
              title={m.someday_write_time_end()}
              actions={end === "" ? m.someday_write_time_unset() : formatClock(end)}
              className="pl-8"
              onClick={() => setPicking("end")}
            />
          )}
        </div>
        {/* why the repeat and the time are faded: they are for one day; it folds in under them when a stretch is chosen */}
        <Collapse show={stretch}>
          <p className="text-caption text-muted-foreground">{m.someday_write_stretch_note()}</p>
        </Collapse>
        {/* the days chosen, in words: the calendar alone does not say where a stretch ends; its place is held */}
        <p aria-live="polite" className="tabular -mb-2 h-6 text-body font-bold">
          {days === undefined ? "" : stretch ? daysLine(days) : formatShortWeekday(days.from)}
        </p>
        <DayCalendar
          mode="range"
          selected={days}
          onChange={(next) => draft.patch({ from: next.from, to: next.to ?? "" })}
        />
        <PageFoot>
          <div className="flex flex-col gap-1">
            <MissingLine>
              {trimmed === ""
                ? m.errors_title_required()
                : days === undefined
                  ? m.someday_write_pick_day()
                  : ""}
            </MissingLine>
            {/* the button is in the bar, outside the form's place in the tree, and the form's own (`form`): its wait locks the form */}
            <Button type="submit" form={formId} size="primary" pending={waiting} disabled={!ready}>
              {m.someday_write_make()}
            </Button>
          </div>
        </PageFoot>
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
        {ask}
      </form>
    );
  }
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
