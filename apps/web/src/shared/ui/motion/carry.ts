import { useLayoutEffect, type RefObject } from "react";
import { EASING } from "./tokens.ts";

const REDUCED = "(prefers-reduced-motion: reduce)";

/** Where each carried element stood in its positioned parent at its last render. */
const stood = new WeakMap<Element, number>();

/**
 * Carries an element to its new place when what is before it changes its length: after each render it is asked where
 * it stands in its positioned parent, and when that is not where it stood it plays the way from there to here in
 * `seconds` as a `translateX`, from where it is seen (an element that is on its way goes on from there). The place is
 * asked of the parent and not of the window, so a parent that is itself moving (a page coming in) carries nothing.
 * It runs on the compositor (Web Animations), so a main thread that is busy does not stretch it. Reduced motion, and
 * the first render: it stands where it is.
 */
export function useCarry(ref: RefObject<HTMLElement | null>, seconds: number): void {
  useLayoutEffect(() => {
    const element = ref.current;
    const parent = element?.offsetParent;
    if (element === null || element === undefined || parent === null || parent === undefined)
      return;
    const slid = new DOMMatrixReadOnly(getComputedStyle(element).transform).m41;
    const left = element.getBoundingClientRect().left - parent.getBoundingClientRect().left - slid;
    const last = stood.get(element);
    stood.set(element, left);
    if (
      last === undefined ||
      Math.abs(last - left) < 0.5 ||
      typeof element.animate !== "function" ||
      matchMedia(REDUCED).matches
    )
      return;
    for (const running of element.getAnimations()) running.cancel();
    element.animate([{ transform: `translateX(${slid + last - left}px)` }, { transform: "none" }], {
      duration: seconds * 1000,
      easing: EASING.enter,
    });
  });
}
