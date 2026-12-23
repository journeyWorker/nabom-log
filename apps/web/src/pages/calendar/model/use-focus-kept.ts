import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * The hours of another day are not shown until they are read and in their place, and the week's days scroll with them on a
 * phone: a browser takes the focus off what it hides, so whoever pressed a day by a key or a reader would be at the top of
 * the page. The focus that was in the `box` as it was hidden goes to the day that is open, once it is there.
 */
export function useFocusKept(box: RefObject<HTMLElement | null>, hidden: boolean): void {
  const lost = useRef(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    if (hidden) {
      lost.current ||= element.contains(document.activeElement);
      return;
    }
    if (!lost.current) return;
    lost.current = false;
    const taken = document.activeElement;
    if (taken !== null && taken !== document.body && !element.contains(taken)) return;
    element
      .closest("main")
      ?.querySelector<HTMLElement>("[role=group] [aria-current=date]")
      ?.focus({ preventScroll: true });
  }, [box, hidden]);
}
