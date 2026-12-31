import { animate, useMotionValue, type MotionValue } from "motion/react";
import { useLayoutEffect, type RefObject } from "react";
import { setFootCover } from "./foot-cover.ts";
import { useReducedMotion } from "./reduced-motion.ts";

/** Seconds a sheet takes to reach its new height (docs/design/system/motion.md "바닥 시트"). */
const FIT = 0.2;

/** How much of what is visible (above the keyboard) a sheet may take; the sheet's `max-height` and the toast's measure agree on it. */
export const SHEET_MAX_SHARE = 0.9;

/**
 * The height of a sheet's body, following its content. When the content changes (the deferral sheet's "날짜 고르기"
 * and "뒤로"), the body does not jump to the new height: it slides there in 200ms ease-out. This is the one place a
 * height is moved instead of a transform, because the sheet is the one area that opens in place and its content
 * height is what changes; the sheet's width, position and the page behind do not move. The first measure is taken
 * without a slide (the sheet is already coming up), and with reduced motion every change is immediate.
 *
 * The same pass tells the toast where the sheet's upper edge is going to be (`setFootCover`): the height the sheet
 * will have, not the one it has on the way, so the toast moves once, in step with the sheet, instead of being re-laid
 * on every frame; and the space the soft keyboard has lifted the sheet by. `active` is false from the moment the
 * sheet starts to close, which takes the height back.
 *
 * `panel` is the sheet itself, bottom-anchored in a fixed viewport element that carries `--sheet-keyboard-inset`
 * (the frame `BottomSheet` puts it in), and `null` until it is in the page. Give the element of `bodyRef` the returned
 * value as its `height` (`style={{ height }}`) with `overflow-y: auto` and `min-h-0`, so a sheet taller than its
 * `max-height` still scrolls. `contentRef`'s is the one child of the body that holds everything, with the padding on it.
 */
export function useSheetFit(
  panel: HTMLElement | null,
  bodyRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  active: boolean,
): MotionValue<number | "auto"> {
  const height = useMotionValue<number | "auto">("auto");
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    const bodyElement = bodyRef.current;
    const contentElement = contentRef.current;
    const viewport = panel?.parentElement;
    if (
      panel === null ||
      viewport === null ||
      viewport === undefined ||
      bodyElement === null ||
      contentElement === null ||
      !active
    )
      return;
    const owner = Symbol("sheet");
    let goal: number | undefined;

    const fit = (): void => {
      const target = contentElement.offsetHeight;
      /* what is not body (the handle, the edge, the safe area) is the same whatever the body is doing now */
      const chrome = panel.offsetHeight - bodyElement.offsetHeight;
      const lift =
        Number.parseFloat(viewport.style.getPropertyValue("--sheet-keyboard-inset")) || 0;
      const limit = (viewport.clientHeight - lift) * SHEET_MAX_SHARE;
      setFootCover(owner, lift + Math.min(chrome + target, limit));
      if (target === goal) return;
      const first = goal === undefined;
      goal = target;
      if (first || reduce) {
        height.set(target);
        return;
      }
      /* the new content is taller than the body is yet: it is clipped, not scrolled, on the way */
      bodyElement.style.overflowY = "hidden";
      void animate(height, target, {
        duration: FIT,
        ease: "easeOut",
        onComplete: () => {
          bodyElement.style.overflowY = "";
        },
      });
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(contentElement);
    /* the viewport (and so the sheet's `max-height`) changes with the panel's own size */
    observer.observe(panel);
    /* the keyboard lifts the sheet without resizing it: its inset is a style on the viewport element */
    const lifted = new MutationObserver(fit);
    lifted.observe(viewport, { attributes: true, attributeFilter: ["style"] });
    return () => {
      observer.disconnect();
      lifted.disconnect();
      height.stop();
      bodyElement.style.overflowY = "";
      setFootCover(owner, 0);
    };
  }, [panel, bodyRef, contentRef, active, reduce, height]);

  return height;
}
