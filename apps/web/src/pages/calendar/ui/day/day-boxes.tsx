import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cx } from "~/shared/lib/classes/index.ts";
import type { DayScroll } from "../../model/use-day-scroll.ts";
import type { DayArrangement } from "../../model/use-day-arrangement.ts";

/** The boxes from the outermost in: each holds the next one under what is its own. */
const ORDER: ReadonlyArray<DayArrangement> = ["phone", "wide", "asIs"];

/** How tall the fade at the foot of the scroll is (`day-more`, `h-6`). */
const FADE_PX = 24;

/**
 * A part of the head, over the day's rows (`z-30`, over what is drawn on the hours). While the band is folded (`fold`) it
 * is held where it is for that many px of the scroll, laid over the hours before the first sight, and then goes by as it
 * always does.
 */
function Held({
  fold,
  top = 0,
  children,
}: {
  readonly fold: number | undefined;
  readonly top?: number;
  readonly children: ReactNode;
}) {
  const held = fold !== undefined;
  return (
    <div
      className={cx("relative z-30 shrink-0", held && "pointer-events-none")}
      style={held ? { marginBottom: -fold } : undefined}
    >
      <div
        data-day-cover={held ? "" : undefined}
        className={cx("bg-background", held && "pointer-events-auto sticky")}
        style={held ? { top } : undefined}
      >
        {children}
      </div>
      {held && <div aria-hidden style={{ height: fold }} />}
    </div>
  );
}

/**
 * The boxes of the day, one in the other: the week's days, then the date line and what stands with it, then the day's own
 * rows. They are the same elements at every width, and one of them scrolls (`useDayArrangement`), so a pick under way, what
 * is written and what is open stand through a fold and an unfold. The scroll is told apart for the router, which puts back
 * what an element was scrolled to at the address it goes to: one day's is never another's, and none is an earlier launch's.
 */
export function DayBoxes({
  arrangement,
  scroll,
  name,
  visible,
  blank,
  receiving,
  room,
  fades,
  week,
  over,
  line,
  children,
}: {
  readonly arrangement: DayArrangement;
  readonly scroll: DayScroll;
  /** The day and the view: whose scroll it is. */
  readonly name: string;
  /** The day is read and in its place. */
  readonly visible: boolean;
  /** Until then the head is not shown either: nothing of it was seen yet, and it is not known whether the day opens past it. */
  readonly blank: boolean;
  /** A row is carried over the day: its own rows take no hover. */
  readonly receiving: boolean;
  /** The room kept at the foot of the scroll for what floats over it. */
  readonly room:
    | { readonly paddingBottom: number; readonly scrollPaddingBottom: number }
    | undefined;
  /** The foot of the scroll fades (`DayTail`): what is brought into sight is brought clear of it. */
  readonly fades: boolean;
  readonly week: ReactNode;
  readonly over: ReactNode;
  /** The band folded to its line, the last of the head while it is. */
  readonly line: ReactNode;
  readonly children: ReactNode;
}) {
  const hidden = blank ? arrangement : "asIs";
  const box = (at: DayArrangement) => {
    const scrolls = at === arrangement;
    const around = ORDER.indexOf(at) < ORDER.indexOf(arrangement);
    return {
      ref: scroll.boxes[at],
      layoutScroll: true /* motion measures what moves into place in here inside the scroll (the rows, the line that adds); a box that does not scroll is at 0 */,
      ...(at === hidden ? { "data-arrive": "" } : {}),
      ...(scrolls && {
        "data-slot": "day-scroll",
        "data-scroll-restoration-id": `day ${performance.timeOrigin} ${arrangement} ${name}`,
        "aria-busy": !visible,
        onScroll: scroll.onScroll,
        onPointerDown: scroll.gesture,
        onTouchMove: scroll.gesture,
        onWheel: scroll.gesture,
        onKeyDown: scroll.gesture,
        style: {
          ...(fades && { scrollPaddingBottom: FADE_PX }),
          ...room,
          ...(scroll.covered > 0 && { scrollPaddingTop: scroll.covered }),
        },
        "data-receiving": receiving ? "" : undefined,
      }),
      className: cx(
        around && "flex min-h-0 flex-1 flex-col",
        /* what is laid over the rows (the head, the lines, the fade) is laid over them alone: the evening question floats over it all */
        at === "phone" && "isolate",
        scrolls &&
          "relative min-h-0 flex-1 overflow-y-auto data-receiving:**:pointer-events-none overscroll-contain [overflow-anchor:none]",
        at === hidden && !visible && "invisible",
      ),
    };
  };
  return (
    <motion.div {...box("phone")}>
      {week !== undefined && <Held fold={scroll.above > 0 ? scroll.fold : undefined}>{week}</Held>}
      <motion.div {...box("wide")}>
        <Held fold={scroll.fold} top={scroll.above}>
          <div ref={scroll.over} data-slot="day-over">
            {over}
          </div>
          {line}
        </Held>
        <motion.div {...box("asIs")}>{children}</motion.div>
      </motion.div>
    </motion.div>
  );
}
