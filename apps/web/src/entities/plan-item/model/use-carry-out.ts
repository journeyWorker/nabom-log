import { useEffect, useMemo, useRef } from "react";
import type { Outside } from "~/shared/ui/index.ts";
import { coverEnd, dayScroller, type Point } from "./axis-point.ts";
import { edgeScroll } from "./edge-scroll.ts";

interface Options<Item> {
  /** The row out of its list: where it floats (under the finger), or `undefined` when it is back in the list or let go. */
  readonly onFloat: (floating: { item: Item; point: Point } | undefined) => void;
  /** The row was let go out of its list at this point: whether it is a place to put it is the screen's to say. */
  readonly onDrop: (item: Item, point: Point) => void;
}

/**
 * The way a row of a list (`ReorderList`) is carried out of it onto the day (D100 F6): one handle orders the list and,
 * out of it, carries the row over the day's axis, where the screen outlines the hour it would stand in. While the row is
 * out of the list over the axis, the axis scrolls under it at its top and bottom edges, an hour at a stay (`edgeScroll`).
 * Let go anywhere out of the list, it is the screen that decides.
 */
export function useCarryOut<Item>(options: Options<Item>): Outside<Item> {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const carried = useRef<{ item: Item; point: Point } | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const stop = (): void => {
    if (frame.current !== undefined) window.cancelAnimationFrame(frame.current);
    frame.current = undefined;
  };
  useEffect(() => stop, []);

  return useMemo(() => {
    const scrollUnder = (scroll: ReturnType<typeof edgeScroll>, box?: DOMRect): void => {
      const now = carried.current;
      const scroller = dayScroller();
      let measured = box;
      if (now !== undefined && scroller !== null) {
        measured ??= scroller.getBoundingClientRect();
        const { x, y } = now.point;
        const over =
          x >= measured.left && x <= measured.right && y >= measured.top && y <= measured.bottom;
        /* the place it would land in moves with the scroll: the screen is told again */
        const edges = { top: coverEnd(scroller, measured.top), bottom: measured.bottom };
        if (scroll(scroller, over ? y : undefined, edges)) latest.current.onFloat(now);
      }
      frame.current = window.requestAnimationFrame(() => scrollUnder(scroll, measured));
    };
    return {
      float: (item, point) => {
        if (point === undefined) {
          carried.current = undefined;
          stop();
          latest.current.onFloat(undefined);
          return;
        }
        carried.current = { item, point };
        latest.current.onFloat(carried.current);
        if (frame.current === undefined) scrollUnder(edgeScroll());
      },
      drop: (item, point) => {
        carried.current = undefined;
        stop();
        latest.current.onDrop(item, point);
      },
    };
  }, []);
}
