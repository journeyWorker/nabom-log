import { Duration } from "effect";
import { ImageFade } from "~/shared/ui/motion/index.ts";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Alert, Button, IconButton } from "~/shared/ui/index.ts";
import {
  Collapse,
  DURATIONS,
  EASES,
  setFootCover,
  useReducedMotion,
} from "~/shared/ui/motion/index.ts";
import { useKeyboardUp } from "~/shared/lib/window/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { afterDelay, monotonicMillis } from "~/shared/runtime/index.ts";
import type { EveningState } from "../../model/use-evening-ask.ts";
import { REVIEW_OPENER } from "~/entities/day-record/index.ts";

function Line({
  floating,
  onWrite,
  onSkip,
}: {
  readonly floating: boolean;
  readonly onWrite: () => void;
  readonly onSkip: () => void;
}) {
  return (
    /* the room around the card is the wrapper's: `Collapse` cuts what is outside its box, and the card's lift and edge are drawn outside the card's own */
    <div data-slot="evening-ask" className={floating ? "mx-auto max-w-md" : "px-margin pt-1 pb-3"}>
      <Alert
        tone="brand"
        compact
        media={
          <ImageFade
            src={characters.squirrel.wave}
            /* the file's own size: the picture's place is held before it is loaded, so the words beside it do not move when it comes */
            width={267}
            height={256}
            alt=""
            draggable={false}
            className="h-10 w-auto"
          />
        }
        action={
          <>
            <Button
              variant="outline"
              size="touch"
              {...openerProps(REVIEW_OPENER)}
              onClick={onWrite}
            >
              {m.day_evening_write()}
            </Button>
            <IconButton variant="ghost" label={m.day_evening_skip()} onClick={onSkip}>
              <IconClose size={20} />
            </IconButton>
          </>
        }
      >
        {m.day_evening_ask()}
      </Alert>
    </div>
  );
}

/**
 * The floating line over the foot of the day: it fades in and out, and while it is there (and not on its way out) it
 * says how much of the foot of the window it covers (`setFootCover`), so a toast (`12/1로 미뤘어요 · 되돌리기`) stands
 * on its upper edge and never over its `돌아보기` and `×`; and how much of the foot of its page it covers (`onCover`), so
 * the day can be scrolled past it: its last rows, its writing line and the focus are never left under it.
 */
function Floating({
  onWrite,
  onSkip,
  onCover,
}: {
  readonly onWrite: () => void;
  readonly onSkip: () => void;
  readonly onCover: (px: number) => void;
}) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const present = useIsPresent();
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null || !present) return;
    const owner = Symbol("evening-ask");
    const report = (): void => {
      setFootCover(owner, window.innerHeight - element.getBoundingClientRect().top);
      const page = element.offsetParent;
      onCover(page === null ? 0 : page.clientHeight - element.offsetTop);
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    /* what comes under the day (a photo that did not go up) lifts the question with the day's foot */
    if (element.offsetParent !== null) observer.observe(element.offsetParent);
    window.addEventListener("resize", report);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", report);
      setFootCover(owner, 0);
      onCover(0);
    };
  }, [present, onCover]);
  return (
    <motion.div
      ref={box}
      inert={!present}
      initial={{ opacity: 0 }}
      animate={{
        opacity: 1,
        transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
      }}
      exit={{
        opacity: 0,
        transition: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
      }}
      className="absolute inset-x-margin bottom-2 z-20"
    >
      <Line floating onWrite={onWrite} onSkip={onSkip} />
    </motion.div>
  );
}

/** How long the field in focus is kept in sight after the keyboard goes: the question and the head coming back (200ms each), with room to spare. */
const COMING_BACK = Duration.millis(600);

/**
 * While the keyboard is up the day's window is as low as the keyboard leaves it, and the question steps aside for it
 * (`EveningCard`): the room it kept under the rows goes (`cover`, 0) and the window of the day gets higher by the place it
 * stood in (200ms, when it was above the rows). A day that was scrolled to its end is scrolled to the new end, which can
 * leave the field that has the focus (the writing line) half out of it: it is brought in where it is not whole, as far as
 * it takes, now and for as long as the window of the day changes size. When the keyboard goes the question and the
 * head come back over the rows (200ms) and the window of the day gets lower again: the field that has the focus is kept
 * in sight the same way for the length of that coming back.
 */
function useFieldInView(keyboard: boolean, cover: number): void {
  const until = useRef(0);
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !keyboard)
      until.current = monotonicMillis() + Duration.toMillis(COMING_BACK);
    was.current = keyboard;
    const watching = (): boolean => keyboard || monotonicMillis() < until.current;
    const scroller = watching() ? document.activeElement?.closest("[data-slot=day-scroll]") : null;
    if (scroller === null || scroller === undefined) return undefined;
    const observer = new ResizeObserver(() => {
      if (watching()) document.activeElement?.scrollIntoView({ block: "nearest" });
    });
    observer.observe(scroller);
    const stop = keyboard
      ? undefined
      : afterDelay(Duration.millis(Math.max(0, until.current - monotonicMillis())), () =>
          observer.disconnect(),
        );
    return () => {
      stop?.();
      observer.disconnect();
    };
  }, [keyboard, cover]);
}

/**
 * The room the day keeps under its rows for the question floating over its foot (`onCover` of `EveningCard`): bottom padding
 * and `scroll-padding-bottom` as high as the question, so the day scrolls on past it and a row moved or a field focused
 * is scrolled clear of it. Only while it floats; the padding moves no row that is seen when it comes.
 */
export function useAskRoom(): readonly [
  { paddingBottom: number; scrollPaddingBottom: number } | undefined,
  (px: number) => void,
] {
  const [cover, setCover] = useState(0);
  useFieldInView(useKeyboardUp(), cover);
  return [cover > 0 ? { paddingBottom: cover, scrollPaddingBottom: cover } : undefined, setCover];
}

/**
 * The evening question: an `Alert` of the squirrel's (`brand`) with its waving picture, `오늘 하루 어땠어요?`, `돌아보기`
 * (it opens the look back, the same name as the door of the date line and of the scene of the day's last check) and `×`
 * (it is not asked again that day). It is the squirrel's one word on the page. It is drawn one of two ways, and the way is
 * the day's from the moment it was opened (`useEveningAsk`): `inline` under the date line (`EveningLine`), a place the page
 * has from its first frame, which gives the room back in 200ms when the person closes it (D40); or `float` over the foot of
 * the day (`EveningCard`), in no place of the page's own (the emotion was read after the day was opened, and a line pushed
 * in by a read would move the day, D40), which fades in and out, moves nothing under it, and lifts the toasts onto its
 * upper edge. While the soft keyboard is up the window it leaves is too low for the question and the writing line both, and
 * the keyboard was the person's doing (D40): the question folds away in the way it came (200ms) and is there again when the
 * keyboard goes. The line that scrolls with the day (`stands`) has gone by with it and stays: folding what is over the line
 * that is written would slide it.
 */
export function EveningLine({
  state,
  stands,
  onWrite,
  onSkip,
}: {
  readonly state: EveningState;
  readonly stands: boolean;
  readonly onWrite: () => void;
  readonly onSkip: () => void;
}) {
  const keyboard = useKeyboardUp();
  return (
    <div data-arrive>
      <Collapse show={state === "inline" && (stands || !keyboard)} duration="base">
        <Line floating={false} onWrite={onWrite} onSkip={onSkip} />
      </Collapse>
    </div>
  );
}

/** The question floating over the foot of the day: outside what scrolls, over the foot of the box around it. */
export function EveningCard({
  state,
  onWrite,
  onSkip,
  onCover,
}: {
  readonly state: EveningState;
  readonly onWrite: () => void;
  readonly onSkip: () => void;
  /** How much of the foot of the page the floating question covers in px, 0 when it does not float (or is going). */
  readonly onCover: (px: number) => void;
}) {
  const keyboard = useKeyboardUp();
  return (
    <div data-arrive>
      <AnimatePresence>
        {state === "float" && !keyboard && (
          <Floating key="float" onWrite={onWrite} onSkip={onSkip} onCover={onCover} />
        )}
      </AnimatePresence>
    </div>
  );
}
