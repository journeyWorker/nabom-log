import { Duration } from "effect";
import { animate, useMotionValue } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { afterDelay } from "~/shared/runtime/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** Slide the row this far to the left to open the postponement sheet (px). */
export const SWIPE_DISTANCE = 56;
const HOLD = Duration.millis(450);
/** Movement under this is still a tap or a hold. */
const SLOP = 10;
const OVERSHOOT = 0.35;

const pull = (dx: number): number => {
  const distance = -dx;
  return -(distance <= SWIPE_DISTANCE
    ? distance
    : SWIPE_DISTANCE + (distance - SWIPE_DISTANCE) * OVERSHOOT);
};

interface Options {
  /** Only a row that can be postponed answers the gestures. */
  readonly enabled: boolean;
  readonly onSwipe: () => void;
  readonly onHold: () => void;
}

/**
 * The two hand gestures of a row that open the postponement sheet: slide left 56px, or hold 450ms. The row keeps
 * `touch-action: pan-y`, so a vertical drag is the browser's scroll (it cancels the pointer and nothing here runs).
 * A gesture that fired marks `consumed` until the next press, and `guard` drops the tap that its release would
 * otherwise make: one movement never has two results.
 */
export function useRowGestures({ enabled, onSwipe, onHold }: Options) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const [swiping, setSwiping] = useState(false);
  const consumed = useRef(false);
  const stop = useRef<(() => void) | undefined>(undefined);
  const latest = useRef({ onSwipe, onHold });

  useEffect(() => {
    latest.current = { onSwipe, onHold };
  });
  useEffect(() => () => stop.current?.(), []);

  const onPointerDownCapture = (event: PointerEvent<HTMLElement>): void => {
    consumed.current = false;
    stop.current?.();
    if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;

    const { pointerId, clientX, clientY } = event;
    let mode: "undecided" | "swipe" = "undecided";
    let dx = 0;
    let cancelHold: (() => void) | undefined;

    const finish = (): void => {
      cancelHold?.();
      cancelHold = undefined;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      stop.current = undefined;
      if (mode === "swipe") {
        setSwiping(false);
        void animate(x, 0, { duration: 0.15, ease: "easeOut" });
      }
    };
    function move(next: globalThis.PointerEvent): void {
      if (next.pointerId !== pointerId) return;
      dx = next.clientX - clientX;
      const dy = next.clientY - clientY;
      if (mode === "undecided") {
        if (Math.hypot(dx, dy) < SLOP) return;
        cancelHold?.();
        cancelHold = undefined;
        if (dx < 0 && Math.abs(dx) > Math.abs(dy)) {
          mode = "swipe";
          consumed.current = true;
          setSwiping(true);
        } else {
          finish();
          return;
        }
      }
      if (!reduce) x.set(pull(dx));
    }
    function up(next: globalThis.PointerEvent): void {
      if (next.pointerId !== pointerId) return;
      const committed = mode === "swipe" && dx <= -SWIPE_DISTANCE;
      finish();
      if (committed) latest.current.onSwipe();
    }
    function cancel(next: globalThis.PointerEvent): void {
      if (next.pointerId === pointerId) finish();
    }

    cancelHold = afterDelay(HOLD, () => {
      cancelHold = undefined;
      consumed.current = true;
      finish();
      latest.current.onHold();
    });
    stop.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  /** Wraps a tap's handler: it does nothing when this press was a gesture. */
  const guard =
    <Args extends ReadonlyArray<unknown>>(run: (...args: Args) => void) =>
    (...args: Args): void => {
      if (consumed.current) return;
      run(...args);
    };

  return {
    x,
    swiping,
    guard,
    handlers: {
      onPointerDownCapture,
      onKeyDownCapture: (_event: KeyboardEvent<HTMLElement>): void => {
        consumed.current = false;
      },
      /** A long press must not open the system's text menu. */
      onContextMenu: (event: MouseEvent<HTMLElement>): void => {
        if (enabled) event.preventDefault();
      },
    },
  };
}
