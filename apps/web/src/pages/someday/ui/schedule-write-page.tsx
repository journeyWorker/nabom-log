import { useCellWeather } from "~/features/weather/index.ts";
import { useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock, type ClockTime } from "~/shared/lib/clock.ts";
import { formatFullDate, formatShortWeekday, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  DatePicker,
  DraftNote,
  LocalWait,
  PageShell,
  showToast,
  TextField,
  usePageBack,
} from "~/shared/ui/index.ts";
import { WriteFields } from "../model/drafts.ts";
import { DayHours } from "./day-hours.tsx";

/**
 * `일정 적기` (`/someday/write/schedule`): a title, the month open to press a day in, and under it the hours of that day
 * (today at first): a free hour pressed makes the plan there, an hour long, and `시간 없이 이 날에` makes it with no time.
 */
export function ScheduleWritePage() {
  return (
    <PageShell title={m.someday_write_schedule()} fallback={{ to: "/someday" }}>
      <ScheduleForm />
    </PageShell>
  );
}

function ScheduleForm() {
  const { add } = useScheduleActions();
  const leave = usePageBack();
  /* what is typed is kept on the device until the plan is made: back, a reload or a fold does not take it */
  const draft = usePageDraft({
    page: "write-schedule",
    schema: WriteFields,
    initial: { title: "" },
  });
  const [error, setError] = useState<string | undefined>(undefined);
  const [day, setDay] = useState<LocalDate>(todayOf());
  const marks = useCellWeather();
  const [waiting, setWaiting] = useState(false);
  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  const make = async (start?: ClockTime): Promise<void> => {
    const title = draft.value.title.trim();
    if (title === "") return setError(m.errors_title_required());
    if (waiting) return;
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
        onValueChange={(next) => {
          draft.patch({ title: next });
          setError(undefined);
        }}
        error={error}
        maxLength={100}
        autoFocus
      />
      <DatePicker selected={day} onSelect={setDay} marks={marks} />
      <section aria-label={formatFullDate(day)} className="flex flex-col gap-2">
        <h2 className="text-subtitle font-bold">{formatFullDate(day)}</h2>
        <Button
          variant="secondary"
          size="touch"
          className="self-start rounded-full"
          pending={waiting}
          onClick={() => void make()}
        >
          {m.someday_write_untimed()}
        </Button>
        <DayHours date={day} onPick={(start) => void make(start)} />
      </section>
    </>
  );
}
