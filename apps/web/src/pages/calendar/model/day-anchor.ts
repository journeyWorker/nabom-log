import { coverEnd, PASSED_LINE_PX } from "~/entities/plan-item/index.ts";
import type { DayAnchor } from "~/shared/lib/day-place.ts";

export const AXIS = "[data-slot=time-axis]";
/** What can stand first in what is seen of a day, in the order it stands: the head, the rows, the line that adds, the hours. */
const FIRSTS = `[data-slot=day-over], [data-fade-active] :is([data-key], [data-slot=follow], ${AXIS}, [data-slot=next-day])`;

/** Where an element begins inside the scroll. */
export const topIn = (scroller: HTMLElement, element: HTMLElement): number =>
  element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

/** What stands first in what is seen of the scroll; nothing at the day's own top. Folded, it is the hours under the head. */
export const anchorIn = (
  scroller: HTMLElement,
  fold: number | undefined,
): DayAnchor | undefined => {
  const from = coverEnd(scroller);
  if (fold !== undefined) {
    const axis = scroller.querySelector(`[data-fade-active] ${AXIS}`);
    return axis === null
      ? undefined
      : { find: AXIS, offset: axis.getBoundingClientRect().top - from };
  }
  if (scroller.scrollTop <= 0) return undefined;
  for (const each of scroller.querySelectorAll<HTMLElement>(FIRSTS)) {
    const box = each.getBoundingClientRect();
    if (box.bottom <= from + 1) continue;
    const { key, slot } = each.dataset;
    return {
      find: key === undefined ? `[data-slot=${slot}]` : `[data-key="${CSS.escape(key)}"]`,
      offset: box.top - from,
    };
  }
  return undefined;
};

/** The scroll that has the anchor stand where it stood; the day's top when it is not in this box. */
export const topAt = (scroller: HTMLElement, { find, offset }: DayAnchor): number => {
  const element =
    scroller.querySelector<HTMLElement>(`[data-fade-active] ${find}`) ??
    scroller.querySelector<HTMLElement>(find);
  if (element === null) return 0;
  /* the hours are seen from under the line that stands over them once the band has gone by */
  const from = find === AXIS ? PASSED_LINE_PX : 0;
  return Math.max(0, topIn(scroller, element) - from - offset);
};
