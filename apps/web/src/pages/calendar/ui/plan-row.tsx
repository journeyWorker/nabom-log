import { motion, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Item } from "~/shared/ui/index.ts";
import { clockOf, useChildren, type Entry } from "~/entities/plan-item/index.ts";
import { BonusMoment, useBonusMoment } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { IconRepeat, PenArrow } from "~/shared/ui/art/index.ts";
import { tiltOf, useJustChanged, useReducedMotion } from "~/shared/ui/motion/index.ts";
import { SWIPE_DISTANCE, useRowGestures } from "../model/use-row-gestures.ts";
import { BonusMark, destinationOf, PostponedMark, ToggleMark } from "./row-mark.tsx";

export interface PlanRowProps {
  readonly entry: Entry;
  /** A plan done today for a later day: the acorn row. */
  readonly bonus: boolean;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  readonly onDefer: (entry: Entry) => void;
  /** The row says its time under its title (the day's list, where a plan at a time is a row too). */
  readonly withTime?: boolean;
  /** The time's line says where the plan is too, cut at the end of the line. */
  readonly place?: boolean;
}

const ARROW_DRAW_SECONDS = 0.42 + 0.15;

/** The pen arrow of the row, one of three wobbles picked from the row's key so it is the same arrow every time. */
const variantOf = (key: string): 0 | 1 | 2 => {
  const rest = Math.abs(tiltOf(key)) % 3;
  return rest === 0 ? 0 : rest === 1 ? 1 : 2;
};

/**
 * One line of the day: the mark (dotted place, sticker, pen arrow or acorn), the title with its tags (in the day's list,
 * the time under it), and the way to the detail. A row that is 안함 also answers a left slide and a long hold with the
 * postponement sheet. It is the body of a row of the day's `ReorderList`, after its handle: only the handle carries the
 * row, so a slide or a hold of the body never changes the order.
 */
export function PlanRow({
  entry,
  bonus,
  onToggle,
  onOpen,
  onDefer,
  withTime = false,
  place = false,
}: PlanRowProps) {
  const reduce = useReducedMotion();
  const detailButton = useRef<HTMLButtonElement>(null);
  /* done before its day: its acorn is stuck on today, and the red panda waves once at that moment (a row that comes already done does not) */
  const moment = useBonusMoment(entry.early && entry.state === "done" ? [entry.key] : [], true);
  const canDefer = !bonus && entry.state === "open";

  /* What was just changed: the sticker lands and the arrow is drawn only on the row that was changed. */
  const [justChanged, drawn] = useJustChanged(entry.state);
  const [previous, setPrevious] = useState(entry.state);
  const [drawnHere, setDrawnHere] = useState(false);
  const [erasing, setErasing] = useState(false);
  if (previous !== entry.state) {
    setPrevious(entry.state);
    if (entry.state === "postponed") setDrawnHere(true);
    setErasing(previous === "postponed" && drawnHere);
  }
  useEffect(() => {
    if (!erasing) return;
    const timer = window.setTimeout(() => setErasing(false), 200);
    return () => window.clearTimeout(timer);
  }, [erasing]);

  const defer = (): void => {
    /* the sheet gives focus back to where it came from: that is this row's detail button */
    detailButton.current?.focus({ preventScroll: true });
    onDefer(entry);
  };
  const gestures = useRowGestures({ enabled: canDefer, onSwipe: defer, onHold: defer });
  const revealed = useTransform(gestures.x, [0, -SWIPE_DISTANCE], [0, 1]);

  const tilt = tiltOf(entry.key);
  const variant = variantOf(entry.key);
  const postponed = entry.state === "postponed";
  const from =
    entry.chainRootOn !== undefined && entry.chainRootOn !== entry.on
      ? entry.chainRootOn
      : undefined;
  const tagged = (postponed && entry.movedTo !== undefined) || from !== undefined || bonus;
  const open = gestures.guard(() => onOpen(entry));
  /* the to-dos that hang on this plan, counted as in the block of the axis (`0/1`): the plan with no time says it too */
  const kids = useChildren(entry.childKey);
  const hanging = kids.items ?? [];
  /* the time under the title, read after it; the acorn row is another day's plan, and its time is that day's */
  const clock = withTime && !bonus ? clockOf(entry) : undefined;
  const clockId = `clock-${entry.key}`;

  return (
    <div className="relative min-w-0 flex-1 self-stretch">
      <BonusMoment show={moment !== undefined} />
      {canDefer && (
        <motion.span
          aria-hidden
          style={{ opacity: revealed }}
          className="pointer-events-none absolute inset-y-0 right-0 flex w-14 items-center justify-center text-label font-medium text-primary-text"
        >
          {m.deferral_label()}
        </motion.span>
      )}
      <motion.div
        style={{ x: gestures.x }}
        {...gestures.handlers}
        className={cx(
          "relative isolate flex min-h-row touch-pan-y select-none items-center",
          gestures.swiping && "bg-background",
        )}
      >
        {bonus ? (
          <BonusMark entry={entry} onDrawn={drawn} />
        ) : postponed || erasing ? (
          <PostponedMark entry={entry} variant={variant} animated={drawnHere} erasing={erasing} />
        ) : (
          <ToggleMark
            entry={entry}
            tilt={tilt}
            stick={justChanged && entry.state === "done"}
            onDrawn={drawn}
            onToggle={gestures.guard(() => onToggle(entry))}
          />
        )}
        {/* the title, its tags and the way on are one button: a tap, a keyboard and a reader all open the detail; its press face is behind it alone, as every line of a list has it (the to-do tab's too) */}
        <Item
          ref={detailButton}
          {...openerProps(entry.key)}
          aria-label={m.day_detail({ title: entry.title })}
          onClick={open}
          className="min-w-0 flex-1 px-1"
          aria-describedby={clock === undefined ? undefined : clockId}
          description={
            clock === undefined ? undefined : (
              <span id={clockId}>
                {place && entry.place !== undefined ? `${clock} · ${entry.place.text}` : clock}
              </span>
            )
          }
          title={
            <span className="flex min-w-0 items-center gap-2">
              <span title={entry.title} className="line-clamp-2 min-w-0 text-body">
                {entry.when?.kind === "span"
                  ? m.day_span_title({
                      title: entry.title,
                      from: formatShort(entry.on),
                      to: formatShort(entry.lastOn),
                    })
                  : entry.title}
              </span>
              {entry.recurring && (
                <IconRepeat size={20} className="shrink-0 text-muted-foreground" />
              )}
              {hanging.length > 0 && (
                <span
                  title={m.plan_block_todos({
                    done: hanging.filter((item) => item.outcome === "done").length,
                    total: hanging.length,
                  })}
                  className="tabular shrink-0 text-caption text-muted-foreground"
                >
                  {m.plan_todos_count({
                    done: hanging.filter((item) => item.outcome === "done").length,
                    total: hanging.length,
                  })}
                </span>
              )}
            </span>
          }
          actions={
            tagged ? (
              <>
                {postponed && entry.movedTo !== undefined && (
                  <motion.span
                    initial={drawnHere && !reduce ? { opacity: 0, x: -4 } : false}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.15,
                      ease: "easeOut",
                      delay: drawnHere && !reduce ? ARROW_DRAW_SECONDS : 0,
                    }}
                    className="hand inline-flex shrink-0 items-center gap-1 text-body text-pen"
                  >
                    <PenArrow variant={variant} size={24} />
                    {destinationOf(entry)}
                  </motion.span>
                )}
                {from !== undefined && (
                  <span className="shrink-0 text-caption text-muted-foreground">
                    {m.day_from({ date: formatShort(from) })}
                  </span>
                )}
                {bonus && <span className="hand shrink-0 text-body text-pen">{m.day_early()}</span>}
              </>
            ) : undefined
          }
        />
      </motion.div>
    </div>
  );
}
