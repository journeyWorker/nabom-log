import { Duration } from "effect";
import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { afterDelay } from "~/shared/runtime/index.ts";
import { coverEnd } from "./axis-point.ts";
import { edgeScroll } from "./edge-scroll.ts";
import { HOUR_PX } from "./day-axis.ts";
import { dragged, type DragMode, type Span } from "./time-steps.ts";

/** A finger held this long on a block chooses it (02-flows 2.3). */
const HOLD = Duration.millis(300);
const SUPPRESS = Duration.millis(80);
/** Movement under this is still a press or a hold (px). */
const SLOP = 8;

interface Options {
  /** Where the block stands now (what a drag begins from). */
  readonly span: Span;
  /** The block is the chosen one: its handles are there, and its body is dragged. */
  readonly selected: boolean;
  /** Only a block whose time can be changed answers the gestures. */
  readonly movable: boolean;
  readonly onSelect: () => void;
  /** Where the block would stand if the finger were lifted now; `undefined` when the drag is over (or taken back). */
  readonly onPreview: (span: Span | undefined) => void;
  /** The finger was lifted on another place: resolves when the write is made (the preview stays until then). */
  readonly onCommit: (span: Span) => Promise<unknown>;
}

/**
 * The hand gestures of a block of the axis: a hold of 300ms chooses it (a touch), the handles at its ends and its chosen
 * body are dragged (a mouse drags the body at once), the time sticks to a quarter of an hour, and at the top and bottom of
 * the scroll the axis scrolls under the finger. One movement is one result: a drag or a hold drops the click its release
 * makes. A window that is folded, unfolded or turned takes the drag back (the block is where it was).
 */
export function useBlockGesture(options: Options) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const stop = useRef<(() => void) | undefined>(undefined);
  const suppress = useRef(false);
  useEffect(() => () => stop.current?.(), []);

  const begin = (event: PointerEvent<HTMLElement>, mode: DragMode | "press"): void => {
    stop.current?.();
    suppress.current = false;
    if (!latest.current.movable || (event.pointerType === "mouse" && event.button !== 0)) return;
    const element = event.currentTarget;
    const { pointerId, clientX: startX, clientY: startY, pointerType } = event;
    const scroller = element.closest<HTMLElement>("[data-slot=day-scroll]");
    const startScroll = scroller?.scrollTop ?? 0;
    const from = latest.current.span;
    const mouse = pointerType === "mouse";
    let lastY = startY;
    let active: DragMode | undefined = mode === "press" ? undefined : mode;
    let current: Span = from;
    let cancelTimer: (() => void) | undefined;
    let frame: number | undefined;
    let armed = false;
    const scrollEdge = edgeScroll();
    const hold = (move: TouchEvent): void => {
      if (move.cancelable) move.preventDefault();
    };

    const apply = (): void => {
      if (active === undefined) return;
      const dy = lastY - startY + ((scroller?.scrollTop ?? 0) - startScroll);
      current = dragged(from, active, (dy / HOUR_PX) * 60);
      latest.current.onPreview(current);
    };
    const scrollUnder = (): void => {
      if (scroller !== null) {
        const { top, bottom } = scroller.getBoundingClientRect();
        scrollEdge(scroller, lastY, { top: coverEnd(scroller, top), bottom });
      }
      apply();
      frame = window.requestAnimationFrame(scrollUnder);
    };
    const startDragging = (): void => {
      active ??= "body";
      suppress.current = true;
      cancelTimer?.();
      cancelTimer = undefined;
      apply();
      frame = window.requestAnimationFrame(scrollUnder);
    };

    const onMove = (move: globalThis.PointerEvent): void => {
      if (move.pointerId !== pointerId) return;
      lastY = move.clientY;
      if (frame !== undefined) return;
      if (Math.hypot(move.clientX - startX, move.clientY - startY) <= SLOP) return;
      // a finger that moves before it is held, on a block that is not chosen, is a scroll: the browser takes it
      if (mode === "press" && !mouse && !latest.current.selected && !armed) cleanup();
      else startDragging();
    };
    const finish = (commit: boolean): void => {
      const dragging = frame !== undefined;
      cleanup();
      afterDelay(SUPPRESS, () => {
        suppress.current = false;
      });
      if (!dragging) return;
      const moved = current.start !== from.start || current.end !== from.end;
      if (commit && moved)
        void latest.current.onCommit(current).finally(() => latest.current.onPreview(undefined));
      else latest.current.onPreview(undefined);
    };
    const onUp = (up: globalThis.PointerEvent): void => {
      if (up.pointerId === pointerId) finish(up.type === "pointerup");
    };
    const onResize = (): void => finish(false);
    function cleanup(): void {
      cancelTimer?.();
      cancelTimer = undefined;
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("touchmove", hold);
      stop.current = undefined;
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("resize", onResize);
    stop.current = () => finish(false);
    if (mode !== "press") startDragging();
    else if (!mouse && !latest.current.selected)
      cancelTimer = afterDelay(HOLD, () => {
        /* chosen: the same touch goes on to drag the body (a finger that holds and then moves), and the page does not scroll under it */
        armed = true;
        suppress.current = true;
        navigator.vibrate?.(10);
        latest.current.onSelect();
        window.addEventListener("touchmove", hold, { passive: false });
      });
  };

  return {
    body: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => begin(event, "press"),
      onClickCapture: (event: MouseEvent<HTMLElement>) => {
        if (!suppress.current) return;
        event.preventDefault();
        event.stopPropagation();
      },
      onContextMenu: (event: MouseEvent<HTMLElement>) => event.preventDefault(),
    },
    handle: (mode: "start" | "end") => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        event.stopPropagation();
        begin(event, mode);
      },
    }),
  };
}
