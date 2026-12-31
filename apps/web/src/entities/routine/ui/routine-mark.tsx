import type { Ref } from "react";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import type { RoutineColor } from "@nabom/domain";
import type { StripLine } from "../model/derive.ts";
import { RoutineDot } from "./routine-sticker.tsx";
import { m } from "~/shared/i18n/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { StickerPresence, StickerStick, tiltOf, useJustChanged } from "~/shared/ui/motion/index.ts";

/** The pale face and ring of a routine's color, the same rule as the circle of a plan or a to-do (`KindCircle`, D71): written whole so the classes are found. */
const PALE: Readonly<Record<RoutineColor, string>> = {
  green: "bg-kind-todo-soft ring-kind-todo-mark",
  coral: "bg-kind-appointment-soft ring-kind-appointment-mark",
  yellow: "bg-kind-anniversary-soft ring-kind-anniversary-mark",
  blue: "bg-kind-important-soft ring-kind-important-mark",
  purple: "bg-kind-fixed-soft ring-kind-fixed-mark",
};

/** A day that has not come: the place of the routine, drawn in the line of its color, dashed (no face: nothing can be stuck there yet). */
const AHEAD: Readonly<Record<RoutineColor, string>> = {
  green: "border-kind-todo-mark",
  coral: "border-kind-appointment-mark",
  yellow: "border-kind-anniversary-mark",
  blue: "border-kind-important-mark",
  purple: "border-kind-fixed-mark",
};

/** The one diameter of a routine's mark, as the schedule's rows have it; the press area around it is the 44px `size-target`. */
const MARK = 28;

/**
 * The circle of a routine that is not stuck: the pale face and ring of its color, or on a day that has not come the
 * dashed line of its color. The line over the axis draws it at 28px, and the line that stands over the day once the
 * band has gone by draws it small, beside the name, for what is still to do.
 */
export function RoutineCircle({
  color,
  size = MARK,
  ahead = false,
  className,
}: {
  readonly color: RoutineColor;
  readonly size?: number;
  readonly ahead?: boolean;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      data-slot="routine-circle"
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full ${ahead ? `border-2 border-dashed ${AHEAD[color]}` : `ring-2 ring-inset ${PALE[color]}`} ${className ?? ""}`}
    />
  );
}

/**
 * One routine of the line over the axis: its circle (44px to press) with its name under it. The circle is the pale face and ring of the
 * routine's color, or its sticker in the same color, darker; a press sticks it or takes it off and asks nothing (but for a sticker that
 * cannot be stuck again, which the strip asks about). A routine that rests on the day is a still mark that takes no press. On a day that has not come the
 * circle is the dashed place of its color and takes no press, and says why (its name for a reader, the strip's line under
 * the circles for the eye). Nothing is faded: the name stays in the quiet ink. The focus ring is drawn inside the press
 * area, so the line that scrolls sideways does not cut it.
 */
export function RoutineMark({
  line,
  locked,
  onToggle,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement>;
  readonly line: StripLine;
  /** The day has not come: nothing is stuck. */
  readonly locked: boolean;
  readonly onToggle: (line: StripLine) => void;
}) {
  const { routine, sticker, resting } = line;
  const stuck = sticker !== undefined;
  const [changed, drawn] = useJustChanged(stuck);
  const landed = changed && stuck;
  const label = resting
    ? m.routine_row_resting({ name: routine.name })
    : locked
      ? m.routine_row_ahead({ name: routine.name })
      : (stuck ? m.routine_row_done : m.routine_row_open)({ name: routine.name });
  return (
    <MotionRow ref={ref} className="shrink-0">
      <Pressable
        aria-label={label}
        disabled={locked || resting}
        onClick={() => onToggle(line)}
        className="group flex w-16 flex-col items-center rounded-chip focus-visible:ring-inset"
      >
        <span className="flex size-target items-center justify-center">
          <span className="grid size-mark place-items-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none *:col-start-1 *:row-start-1">
            {resting ? (
              <span
                aria-hidden
                className="flex size-mark items-center justify-center rounded-full bg-tile text-caption font-medium text-muted-foreground"
              >
                {m.routine_rest_mark()}
              </span>
            ) : (
              <>
                {!stuck && <RoutineCircle color={routine.color} ahead={locked} />}
                <StickerPresence show={stuck}>
                  <StickerStick
                    tilt={tiltOf(sticker?.id ?? routine.id)}
                    play={landed}
                    onDrawn={drawn}
                  >
                    <RoutineDot
                      color={routine.color}
                      size={MARK}
                      className="rounded-full shadow-raised"
                    />
                  </StickerStick>
                </StickerPresence>
              </>
            )}
          </span>
        </span>
        <span
          aria-hidden
          title={routine.name}
          className="-mt-1 line-clamp-2 w-full px-1 text-center text-caption leading-4 break-words text-muted-foreground"
        >
          {routine.name}
        </span>
      </Pressable>
    </MotionRow>
  );
}
