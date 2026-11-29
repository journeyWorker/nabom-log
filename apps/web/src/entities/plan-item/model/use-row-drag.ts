import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { dayScroller, type Point } from "./axis-point.ts";
import { edgeScroll } from "./edge-scroll.ts";

/** A finger held this long on a row picks it up (07-responsive 5.1); a mouse and a pen pick it up by moving. */
const HOLD_MS = 300;
const SLOP = 8;

interface Options<Item> {
  /** The row is in the hand: where it floats (under the finger), or `undefined` when it is let go. */
  readonly onFloat: (floating: { item: Item; point: Point } | undefined) => void;
  /** The row was let go at this point: whether it is a place to put it is the screen's to say. */
  readonly onDrop: (item: Item, point: Point) => void;
}

/**
 * A row of the list picked up and carried over the day's axis: by its handle (at once), or by its body (a finger after
 * 300ms, a mouse by moving). While it is carried the axis scrolls under it at its top and bottom edges. Let go anywhere
 * (also where there is no place) it is the screen that decides; a window that is folded or turned takes the row back.
 * One movement is one result: a carried row drops the click its release makes.
 */
export function useRowDrag<Item>(options: Options<Item>) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const stop = useRef<(() => void) | undefined>(undefined);
  const suppress = useRef(false);
  useEffect(() => () => stop.current?.(), []);

  const begin = (event: PointerEvent<HTMLElement>, item: Item, handle: boolean): void => {
    stop.current?.();
    suppress.current = false;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const { pointerId, clientX: startX, clientY: startY, pointerType } = event;
    const mouse = pointerType !== "touch";
    let point: Point = { x: startX, y: startY };
    let carried = false;
    let timer: number | undefined;
    let frame: number | undefined;
    const scrollEdge = edgeScroll();

    const hold = (move: TouchEvent): void => {
      if (move.cancelable) move.preventDefault();
    };
    /* where the screen was last told the row floats: it is told again only when the finger moved or the axis scrolled under it (the place the row would land in moves with the scroll) */
    let told: Point | undefined;
    const float = (scrolled = false): void => {
      if (!scrolled && told !== undefined && told.x === point.x && told.y === point.y) return;
      told = point;
      latest.current.onFloat({ item, point });
    };
    /* the scroller does not move while a row is carried (a turn or a fold of the window lets the row go): it is measured once */
    let box: { left: number; right: number; top: number; bottom: number } | undefined;
    const scrollUnder = (): void => {
      const scroller = dayScroller();
      let scrolled = false;
      if (scroller !== null) {
        box ??= scroller.getBoundingClientRect();
        const over =
          point.x >= box.left &&
          point.x <= box.right &&
          point.y >= box.top &&
          point.y <= box.bottom;
        scrolled = scrollEdge(scroller, over ? point.y : undefined, box);
      }
      float(scrolled);
      frame = window.requestAnimationFrame(scrollUnder);
    };
    const pickUp = (): void => {
      carried = true;
      suppress.current = true;
      window.clearTimeout(timer);
      // a finger that carries a row does not scroll the list: the first move decides, so this is on before it
      window.addEventListener("touchmove", hold, { passive: false });
      float();
      frame = window.requestAnimationFrame(scrollUnder);
    };
    const onMove = (move: globalThis.PointerEvent): void => {
      if (move.pointerId !== pointerId) return;
      point = { x: move.clientX, y: move.clientY };
      if (carried) return;
      if (Math.hypot(point.x - startX, point.y - startY) <= SLOP) return;
      // a finger that moves before it is held is a scroll of the list: the browser takes it
      if (!mouse && !handle) cleanup();
      else pickUp();
    };
    const finish = (drop: boolean): void => {
      const wasCarried = carried;
      cleanup();
      window.setTimeout(() => {
        suppress.current = false;
      }, 80);
      if (!wasCarried) return;
      latest.current.onFloat(undefined);
      if (drop) latest.current.onDrop(item, point);
    };
    const onUp = (up: globalThis.PointerEvent): void => {
      if (up.pointerId === pointerId) finish(up.type === "pointerup");
    };
    const onResize = (): void => finish(false);
    function cleanup(): void {
      window.clearTimeout(timer);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      window.removeEventListener("touchmove", hold);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("resize", onResize);
      stop.current = undefined;
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("resize", onResize);
    stop.current = () => finish(false);
    if (handle) pickUp();
    else if (!mouse) timer = window.setTimeout(pickUp, HOLD_MS);
  };

  return {
    /** For the handle of a row: it is picked up at once. */
    grip: (item: Item) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        event.stopPropagation();
        begin(event, item, true);
      },
    }),
    /** For the body of a row: picked up by a hold or by moving; the click of a row that was carried is dropped. */
    body: (item: Item) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => begin(event, item, false),
      onClickCapture: (event: MouseEvent<HTMLElement>) => {
        if (!suppress.current) return;
        event.preventDefault();
        event.stopPropagation();
      },
      onContextMenu: (event: MouseEvent<HTMLElement>) => event.preventDefault(),
    }),
  };
}
