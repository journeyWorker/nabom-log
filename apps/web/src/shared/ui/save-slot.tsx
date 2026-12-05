import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "../lib/classes/index.ts";
import { DURATIONS, EASES, useReducedMotion } from "./motion/index.ts";

/**
 * The form's gap (`gap-3`, `gap-4`, `gap-5` of its flex column) and the two classes that take it into the slot: the
 * slot's own top margin cancels the gap the form puts before every child (a child of height 0 gets it too), and the
 * same length is the slot's padding, inside the height that opens. So the room opens as one length (gap and button
 * together) and nothing under it jumps at the first or the last frame.
 */
const GAP = {
  3: { cancel: "-mt-3", inside: "pt-3" },
  4: { cancel: "-mt-4", inside: "pt-4" },
  5: { cancel: "-mt-5", inside: "pt-5" },
} as const;

/**
 * The button that saves a form which opens on what is already there: `저장` is only for a change, and the change is the
 * person's own, so the button comes when they make it. What is under it gives way in 200ms (the height opens, ease-out:
 * no jump, and the form's gap before the button opens with it, not before it) and when the change is taken back the
 * button leaves in 150ms and what is under it comes up; with reduced motion the slot only fades. Nothing the person did not do
 * moves this (a status, a read that lands): that is the rule of D40 (docs/design/system/motion.md "사용자가 일으킨 것은
 * 자리를 내주고, 아닌 것은 움직이지 않는다"). `gap` is the gap of the form this stands in.
 *
 * The button comes while a field of the form has the focus, and on a phone the soft keyboard covers the foot of the
 * form: the page's layout shrinks above the keyboard (`interactive-widget=resizes-content`) and the page scrolls, but
 * the browser only scrolls the field being typed in into view, not what is under it. So the button is scrolled to just
 * above the keyboard, once, when the room has opened (it is measured at its whole height only then), and again when a
 * field takes the focus or the visible area changes size (`nearest`: no move when it is in view; the page's
 * `scroll-padding-bottom` is the room it keeps from the edge).
 */
export function SaveSlot({
  show,
  gap = 4,
  children,
}: {
  /** Something was changed: the button is there. */
  readonly show: boolean;
  /** The gap of the form's column, in the units of its `gap-N`. */
  readonly gap?: keyof typeof GAP;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const slot = useRef<HTMLDivElement>(null);
  /** The room is open to its whole height (no motion is on its way). */
  const open = useRef(true);
  /** Whether this slot has been without its button: a button that comes after that is a change the person made (with motion); one that was there from the first draw is a form that opens on a draft. */
  const hidden = useRef(false);
  const bring = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!show) hidden.current = true;
    const entering = hidden.current && !reduce;
    const element = slot.current;
    if (!show || element === null) return;
    const form = element.closest("form");
    const now = (): void => {
      if (open.current && form?.contains(document.activeElement) === true)
        element.scrollIntoView({ block: "nearest" });
    };
    bring.current = now;
    open.current = !entering;
    now();
    // the keyboard comes after the focus (and a form that opens on a draft has its button before any focus), so the button is
    // brought when a field takes the focus and when the visible area changes size
    form?.addEventListener("focusin", now);
    window.visualViewport?.addEventListener("resize", now);
    return () => {
      bring.current = () => undefined;
      form?.removeEventListener("focusin", now);
      window.visualViewport?.removeEventListener("resize", now);
    };
  }, [show, reduce]);
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="save"
          ref={slot}
          data-slot="save-slot"
          initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
          animate={{
            height: "auto",
            opacity: 1,
            transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
          }}
          exit={{
            ...(reduce ? {} : { height: 0 }),
            opacity: 0,
            transition: {
              // The moving edge decelerates into its final position; the fading button uses the exit curve.
              height: { duration: DURATIONS.fast, ease: EASES.enter },
              opacity: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
            },
          }}
          onAnimationComplete={() => {
            open.current = true;
            bring.current();
          }}
          className={cx("flex flex-col overflow-hidden", GAP[gap].cancel)}
        >
          <div className={cx("flex flex-col", GAP[gap].inside)}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
