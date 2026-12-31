import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useRef, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock, type ClockTime } from "~/shared/lib/clock.ts";
import { formatFullDate, formatShortWeekday, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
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
 *
 * While the title is typed the soft keyboard leaves room for a week of the calendar at most, and a swipe on it would turn
 * months under the keyboard. So the keyboard goes when the title is done: at the keyboard's `완료` (the title's Enter,
 * which makes nothing), and when a finger is put on the calendar, as a list that is scrolled puts the keyboard away on a
 * phone. The whole month is then in sight under the finger.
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
  const titleForm = useRef<HTMLFormElement>(null);
  const { leave, ask } = useLeaveAsk({ changed: draft.ready && draft.value.title !== "" });
  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    const title = draft.value.title.trim();
    const make = (start?: ClockTime): Promise<void> =>
      runBrowser(
        Effect.gen(function* () {
          if (title === "" || waiting) return;
          setWaiting(true);
          const kept = yield* tryPromise(() =>
            add({
              title,
              category: "appointment",
              on: day,
              ...(start === undefined
                ? {}
                : { when: { kind: "timed", start, end: anHourAfter(start) } }),
            }),
          );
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
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      );

    /** The title is done: its field lets the focus go, and the soft keyboard goes with it. */
    const doneTyping = (): void => {
      const typing = document.activeElement;
      if (typing instanceof HTMLElement && titleForm.current?.contains(typing) === true)
        typing.blur();
    };

    body = (
      <>
        <form
          ref={titleForm}
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            doneTyping();
          }}
        >
          <TextField
            label={m.someday_title_label()}
            note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
            value={draft.value.title}
            onValueChange={(next) => draft.patch({ title: next })}
            maxLength={100}
            enterKeyHint="done"
            autoFocus
          />
        </form>
        <div className="contents" onPointerDownCapture={doneTyping}>
          <DayCalendar mode="day" selected={day} min={todayOf()} onSelect={setDay} />
        </div>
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
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
