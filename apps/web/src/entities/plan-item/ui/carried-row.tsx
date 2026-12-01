import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Point } from "../model/axis-point.ts";

/** The room between the card and what it stands off from: the finger, or the day it is over. */
const OFF_PX = 12;

/**
 * The row that is carried out of its list: its title on a small card that does not take the press (D100 F6). It stands
 * off the finger, above it and to its right, so the hour under it and the outline of that hour stay in sight; over a day
 * of the month it stands on the day's upper edge, so the day's tile, its number and its outline are all seen whole.
 */
export function CarriedRow({ title, point }: { readonly title: string; readonly point: Point }) {
  const card = useRef<HTMLDivElement>(null);
  /* where it stands is read from what is under the finger (the card takes no press, so it is never what is found) and set
     before the frame is painted: fixed and moved by transform, it scrolls nothing and moves nothing as it follows */
  useLayoutEffect(() => {
    const element = card.current;
    if (element === null) return;
    const day = document
      .elementFromPoint(point.x, point.y)
      ?.closest("[data-place-day]")
      ?.getBoundingClientRect();
    element.style.transform =
      day === undefined
        ? `translate3d(${point.x + OFF_PX}px, ${point.y - OFF_PX}px, 0) translateY(-100%)`
        : `translate3d(${day.left + day.width / 2}px, ${day.top - OFF_PX / 2}px, 0) translate(-50%, -100%)`;
  }, [point.x, point.y]);
  return createPortal(
    <div
      ref={card}
      aria-hidden
      data-slot="carried-row"
      className="pointer-events-none fixed top-0 left-0 z-50 max-w-48 truncate rounded-surface bg-card px-3 py-1.5 text-label font-bold shadow-overlay ring-1 ring-border"
    >
      {title}
    </div>,
    document.body,
  );
}
