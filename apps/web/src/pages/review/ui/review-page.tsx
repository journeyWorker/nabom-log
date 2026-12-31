import { Fade, useReducedMotion } from "~/shared/ui/motion/index.ts";
import { useNavigate } from "@tanstack/react-router";
import { Duration, Match } from "effect";
import { useEffect, useRef, useState } from "react";
import {
  REVIEW_OPENER,
  useDayPhotos,
  useDayRecord,
  useEmotions,
  useLargeText,
  useRecordActions,
} from "~/entities/day-record/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { formatFullDate, formatShort, type LocalDate } from "~/shared/lib/dates.ts";
import { openerState } from "~/shared/lib/opener-focus.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import {
  Button,
  ErrorState,
  IconButton,
  PageFoot,
  PageShell,
  StepperContent,
  StepperDots,
  usePageBack,
} from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { useReviewFlow, type ReviewFlow, type Step } from "../model/use-review-flow.ts";
import { CardStep } from "./card-step.tsx";
import { DiaryStep } from "./diary-step.tsx";
import { LineStep } from "./line-step.tsx";
import { MoodStep } from "./mood-step.tsx";
import { ReviewPending } from "./review-pending.tsx";
import { TodayStep } from "./today-step.tsx";

/** The way the face flies to the head of the line's step takes this long (the press that starts it is held for it): 160ms. */
const PRESS_DELAY = Duration.millis(160);

/** The name of each step, said in the head beside where it stands (`감정 · 2/5`). */
const STEP_NAMES: Readonly<Record<Step, Say>> = {
  today: m.record_step_name_today,
  mood: m.record_step_name_mood,
  line: m.record_step_name_line,
  diary: m.record_step_name_diary,
  card: m.record_step_name_card,
};

/** `×` at the head: the whole look back is closed, from any step before the card (the card's way out is its foot's `닫기`). */
function CloseButton() {
  const leave = usePageBack();
  return (
    <IconButton variant="ghost" label={m.common_close()} onClick={leave}>
      <IconClose size={24} />
    </IconButton>
  );
}

function Body({ date, flow }: { readonly date: LocalDate; readonly flow: ReviewFlow }) {
  const online = useOnline();
  const navigate = useNavigate();
  const actions = useRecordActions();
  const leave = usePageBack();
  const reduce = useReducedMotion();
  const day = useDayRecord(date);
  const emotions = useEmotions();
  const photos = useDayPhotos(date);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [pressed, setPressed] = useState(0);
  const [flying, setFlying] = useState(false);
  const cancelFly = useRef<(() => void) | undefined>(undefined);
  const { step } = flow;
  useEffect(() => () => cancelFly.current?.(), [step]);
  /* another step: nothing flies on it */
  const [shownStep, setShownStep] = useState(step);
  if (shownStep !== step) {
    setShownStep(step);
    setFlying(false);
  }

  const mood = day.record.mood;
  /* Keep the saved face, but do not add a second choice for a hidden or deleted homonym. */
  const choices = emotions.emotions.filter((emotion) => {
    if (!emotion.hidden && emotion.deleted !== true) return true;
    if (emotion.id !== mood) return false;
    const name = emotion.name.normalize();
    return !emotions.emotions.some(
      (other) => !other.hidden && other.deleted !== true && other.name.normalize() === name,
    );
  });
  const chosen = mood === undefined ? undefined : emotions.byId.get(mood);
  const current = choices.find((emotion) => emotion.id === picked) ?? chosen ?? choices[0];
  const unread = emotions.status === "error" || (emotions.status === "pending" && !online);

  const choose = (): void => {
    if (current === undefined || flying) return;
    setFlying(true);
    void actions.chooseMood(date, current.id);
    setPressed((count) => count + 1);
    cancelFly.current?.();
    cancelFly.current = afterDelay(reduce ? Duration.zero : PRESS_DELAY, () => {
      setFlying(false);
      flow.next();
    });
  };

  return (
    <>
      <div className="relative flex flex-1 flex-col gap-3">
        {/* the head of the steps: where the person is, in dots; it stands still while a step comes in under it */}
        <StepperDots
          at={flow.position.of - 1}
          total={flow.position.total}
          className="mx-auto w-full max-w-40"
        />
        <StepperContent step={step} at={flow.position.of} className="flex-1">
          {Match.value(step).pipe(
            Match.when("today", () => <TodayStep stickers={flow.stickers} />),
            Match.when("mood", () => (
              <Fade
                face={
                  current !== undefined
                    ? "mood"
                    : emotions.status === "pending" && !unread
                      ? "pending"
                      : "error"
                }
                className="flex flex-1 [&>div]:flex [&>div]:flex-1 [&>div]:flex-col"
              >
                {current !== undefined ? (
                  <MoodStep
                    choices={choices}
                    current={current}
                    pressed={pressed}
                    onSelect={setPicked}
                    onManage={() => void navigate({ to: "/moods" })}
                    onClear={
                      mood === undefined
                        ? undefined
                        : () => {
                            setPicked(undefined);
                            void actions.clearMood(date);
                          }
                    }
                  />
                ) : emotions.status === "pending" && !unread ? (
                  <ReviewPending />
                ) : (
                  <ErrorState
                    title={m.record_faces_unread()}
                    exit={{
                      label: m.day_reload(),
                      onClick: () => {
                        emotions.refetch();
                      },
                    }}
                  />
                )}
              </Fade>
            )),
            Match.when("line", () => (
              <LineStep date={date} emotion={chosen} held={day.record.line} online={online} />
            )),
            Match.when("diary", () => <DiaryStep date={date} online={online} />),
            Match.when("card", () => (
              <CardStep
                emotion={chosen}
                line={day.record.line}
                diary={day.record.diary}
                photos={photos.photos}
                stickers={flow.stickers}
                fresh={flow.fresh}
                onGo={flow.go}
              />
            )),
            Match.exhaustive,
          )}
        </StepperContent>
      </div>
      <PageFoot>
        <Fade
          face={
            step === "card" ? "close" : step === "mood" && current !== undefined ? "choose" : "next"
          }
          className="w-full"
        >
          {step === "card" ? (
            <Button size="primary" className="w-full" onClick={leave}>
              {m.common_close()}
            </Button>
          ) : step === "mood" && current !== undefined ? (
            <Button size="primary" className="w-full" disabled={flying} onClick={choose}>
              {m.record_choose()}
            </Button>
          ) : (
            <Button
              size="primary"
              className="w-full"
              onClick={() => {
                flow.next();
                if (step === "diary") telemetry.track(Event.DayReviewCompleted, {});
              }}
            >
              {m.record_next()}
            </Button>
          )}
        </Fade>
      </PageFoot>
    </>
  );
}

/**
 * The look back of a day (`/day/$date/review`), a place of its own over the whole window (`PageShell` `window`; the
 * content stands in the middle at 560px from 600px): what was stuck, the emotion, the line, the photos and the diary,
 * and the day's one card (docs/design/service-v3/02 §10, brief evening-review). The head's `←` is the step before (the
 * page is left from the first step) and `×` closes it, as Esc does from any step; on the card, the last step, the foot's
 * `닫기` is the one way out and the head has no `×` beside it. The day's face spot, the evening question, the scene of the last
 * check and the album's day all open it. A day whose emotion is already left opens at its card on a new visit.
 * The open visit resumes at its last step. What is written is kept as it is written, on the device first; what the screen needs to
 * begin (the day, the stickers) is read before anything is drawn, so no step is drawn and then replaced: until then the head
 * says the date only, the step's name and number (`스티커 · 1/5`) come with the first step.
 *
 * The head is one line on a phone (J-4 of the design review of 2026.12.02-7): the date is the person's short notation
 * (`11/30`, the day behind it says the weekday), and the step's name and number are one unbreakable group, so the number
 * never stands alone on a line. With a base text over 18px it is two lines at every step: the date with the number, and
 * the step's name. A reader hears the whole date.
 */
export function ReviewPage({ date }: { readonly date: LocalDate }) {
  const flow = useReviewFlow(date, useOnline());
  const large = useLargeText();
  const position = flow.ready
    ? m.record_step_position({
        step: STEP_NAMES[flow.step](),
        of: flow.position.of,
        total: flow.position.total,
      })
    : undefined;
  return (
    <PageShell
      title={
        <span className="text-[length:clamp(var(--text-body),4vw,var(--text-title))]">
          {/* with large letters the head is two lines at every step, the number beside the date, so it never stands alone */}
          {large && position !== undefined ? (
            <>
              <span className="block leading-tight whitespace-nowrap">
                {formatShort(date)} · {flow.position.of}/{flow.position.total}
              </span>
              <span className="block leading-tight whitespace-nowrap">
                {STEP_NAMES[flow.step]()}
              </span>
            </>
          ) : (
            <>
              {formatShort(date)}
              {position !== undefined && (
                <>
                  {" "}
                  · <span className="whitespace-nowrap">{position}</span>
                </>
              )}
            </>
          )}
        </span>
      }
      titleLabel={
        position === undefined ? formatFullDate(date) : `${formatFullDate(date)} · ${position}`
      }
      /* opened by its address there is no day behind it: the day it goes to gives the focus to its 돌아보기 (C-24) */
      fallback={{ to: "/day/$date", params: { date }, state: openerState(REVIEW_OPENER) }}
      placement="window"
      foot
      /* the emotion's step has no field: it is laid out on the window without the keyboard, which the line's keyboard may still be leaving (D132) */
      keyboardFree={flow.ready && flow.step === "mood"}
      stepBack={flow.back}
      beforeLeave={flow.close}
      actions={
        <Fade inline face={!(flow.ready && flow.step === "card") && "close"}>
          <CloseButton />
        </Fade>
      }
    >
      <Fade
        face={flow.failed ? "error" : flow.ready ? "body" : "pending"}
        className="flex min-h-0 flex-1 [&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col"
      >
        {flow.failed ? (
          <ErrorState title={m.record_day_unread()} onRetry={flow.reload} />
        ) : flow.ready ? (
          <Body date={date} flow={flow} />
        ) : (
          <ReviewPending />
        )}
      </Fade>
    </PageShell>
  );
}
