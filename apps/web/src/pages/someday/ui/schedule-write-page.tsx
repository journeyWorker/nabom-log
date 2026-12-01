import { useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock, type ClockTime } from "~/shared/lib/clock.ts";
import { formatFullDate, formatShortWeekday, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  DraftNote,
  LocalWait,
  MissingLine,
  PageFoot,
  PageShell,
  showToast,
  TextField,
  useLeaveAsk,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { WriteFields } from "../model/drafts.ts";
import { DayHours } from "./day-hours.tsx";

/**
 * `일정 적기` (`/someday/write/schedule`): a title, the month open to press a day in, and under it the hours of that day
 * (today at first): a free hour pressed makes the plan there, an hour long, and `시간 없이 이 날에`, in the bar fixed at
 * the foot, makes it with no time. While the title is missing the button and the hours are faded and take no press, and
 * the line over the button says what is missing (D78). The button is in the bar and not under the calendar, which is a
 * window that scrolls its months: the way to make the plan is in the first screen, not past the calendar.
 */
export function ScheduleWritePage() {
  return (
    <PageShell title={m.someday_write_schedule()} fallback={{ to: "/someday" }} foot>
      <ScheduleForm />
    </PageShell>
  );
}

function ScheduleForm() {
  const { add } = useScheduleActions();
  /* what is typed is kept on the device until the plan is made: back, a reload or a fold does not take it, and leaving with it asks first */
  const draft = usePageDraft({
    page: "write-schedule",
    schema: WriteFields,
    initial: { title: "" },
  });
  const [day, setDay] = useState<LocalDate>(todayOf());
  const [waiting, setWaiting] = useState(false);
  const { leave, ask } = useLeaveAsk({ changed: draft.ready && draft.value.title !== "" });
  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  const title = draft.value.title.trim();
  const make = async (start?: ClockTime): Promise<void> => {
    if (title === "" || waiting) return;
    setWaiting(true);
    const kept = await add({
      title,
      category: "appointment",
      on: day,
      ...(start === undefined ? {} : { when: { kind: "timed", start, end: anHourAfter(start) } }),
    });
    setWaiting(false);
    if (!kept) return;
    draft.discard();
    showToast({
      message: m.someday_wrote_toast({
        when:
          start === undefined
            ? formatShortWeekday(day)
            : `${formatShortWeekday(day)} ${formatClock(start)}`,
      }),
    });
    leave();
  };

  return (
    <>
      <TextField
        label={m.someday_title_label()}
        note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
        value={draft.value.title}
        onValueChange={(next) => draft.patch({ title: next })}
        maxLength={100}
        autoFocus
      />
      <DayCalendar mode="day" selected={day} min={todayOf()} onSelect={setDay} />
      <section aria-label={formatFullDate(day)} className="flex flex-col gap-2">
        <h2 className="text-subtitle font-bold">{formatFullDate(day)}</h2>
        <DayHours date={day} disabled={title === ""} onPick={(start) => void make(start)} />
      </section>
      <PageFoot>
        <div className="flex flex-col gap-1">
          <MissingLine>{title === "" ? m.errors_title_required() : ""}</MissingLine>
          {/* the title's Enter makes nothing: the day and the hour are still to be chosen, and today is only where the calendar begins */}
          <Button
            size="primary"
            pending={waiting}
            disabled={title === ""}
            onClick={() => void make()}
          >
            {m.someday_write_untimed()}
          </Button>
        </div>
      </PageFoot>
      {ask}
    </>
  );
}
