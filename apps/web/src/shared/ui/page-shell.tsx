import type { NavigateOptions } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { m } from "../i18n/index.ts";
import { cx } from "../lib/cx.ts";
import { registerLeaveGuard } from "../lib/leave-guards.ts";
import { useBackTo } from "../lib/use-back-to.ts";
import { AppBar } from "./app-bar.tsx";

/**
 * What the pages open now keep inert, with how many hold each (a page over a page): an element that was inert before
 * any page came (`own` false) is left as it was.
 */
const held = new Map<Element, { count: number; own: boolean }>();

/**
 * What stays reachable behind the page: the layers (a bottom sheet) and the toasts that mark their portal on `<body>` for
 * themselves, and the side navigation (it stands beside the page, not behind it, and a press of it asks the page first).
 */
const LEFT_ALONE = "[data-top-layer], [data-side-nav]";

/** Past the right edge of the screen: where the body of the page waits before it comes in and goes to when it leaves. */
const LAYER_SIDE = "100vw";

/**
 * Makes all that is behind `page` inert (the screen it covers and the tab bar): every sibling of it and of each of its
 * ancestors up to `<body>`, so Tab goes round inside the page and a reader does not walk on behind it. Returns the
 * way to undo it. What is added behind later is not covered; the page is opened over what is already there.
 */
function holdBehind(page: HTMLElement): () => void {
  const mine: Element[] = [];
  for (let node: HTMLElement = page; node !== document.body;) {
    const parent = node.parentElement;
    if (parent === null) break;
    for (const sibling of parent.children) {
      if (sibling === node || sibling.matches(LEFT_ALONE)) continue;
      const was = held.get(sibling);
      if (was === undefined) held.set(sibling, { count: 1, own: !sibling.hasAttribute("inert") });
      else was.count += 1;
      sibling.setAttribute("inert", "");
      mine.push(sibling);
    }
    node = parent;
  }
  return () => {
    for (const sibling of mine) {
      const was = held.get(sibling);
      if (was === undefined) continue;
      was.count -= 1;
      if (was.count > 0) continue;
      held.delete(sibling);
      if (was.own) sibling.removeAttribute("inert");
    }
  };
}

const LeaveContext = createContext<(() => void) | undefined>(undefined);

/** Where `PageFoot` puts what it is given: the foot bar of the page it is in (none when the page has no foot). */
const FootContext = createContext<HTMLElement | null>(null);

/**
 * What stands in the foot bar of the `PageShell` it is in (`foot`): drawn where it is written, so it has the state of the
 * form it belongs to, and placed in the bar, which is fixed at the bottom of the screen. A button there that belongs to
 * a form of the body (`form="id"`) is that form's button: its wait locks the form.
 */
export function PageFoot({ children }: { readonly children: ReactNode }) {
  const bar = useContext(FootContext);
  return bar === null ? null : createPortal(children, bar);
}

/**
 * The way out of the page the component is in (it is in a `PageShell`): what Cancel, a saved write and a deleted row
 * call. It plays the page's exit, then goes back to where the page was opened from (`useBackTo`).
 */
export function usePageBack(): () => void {
  const leave = useContext(LeaveContext);
  if (leave === undefined) throw new Error("usePageBack is used inside a PageShell");
  return leave;
}

/**
 * A screen of its own, for what is written or changed over several fields: the head (a way back and the name), the
 * body at the width of the phone column, and room under it. Put the button that saves at the foot of the form, in
 * the body.
 *
 * It is the whole screen, over the tab bar (the keyboard takes half of a phone, and a tab bar left over the form
 * would cover its button), and scrolls by itself: a field that takes the focus scrolls to above the foot, the
 * router keeps its scroll for the entry (`data-scroll-restoration-id`), and the screen behind is not scrolled.
 * All that is behind it, the tab bar too, is inert while it is there (also while it leaves): Tab goes round inside
 * the page, and what the page covers is not read. It is let go when the page is gone, in the same commit that
 * restores the focus to where the page was opened from.
 * Its paper and its head stay where they are; only the body under the head comes in from the right in 200ms ease-out
 * and leaves to the right in 150ms ease-in (the day over the calendar moves alike: `DayLayer`); at once when motion
 * is reduced. The head is the same in the same place before, during and after the move. The head's way back plays the exit; so does
 * `usePageBack()` for the buttons in the body. The browser's back and the edge swipe leave without it.
 *
 * `foot` is a bar that stays at the bottom edge of the screen, above the keyboard, whatever is scrolled (a form's `저장`);
 * what is in it is put there by a `PageFoot`, and the bar is not drawn while it holds nothing.
 *
 * `fallback` is where the way back goes when the page was opened by its address and nothing is behind it.
 * `beforeLeave` is asked first by the head's back and by `usePageBack()`: when it returns true it has put a question to
 * the person (what would be lost) and the page stays; it is for a page whose leaving cannot be undone.
 */
export function PageShell({
  title,
  fallback,
  beforeLeave,
  actions,
  foot,
  className,
  children,
}: {
  readonly title: string;
  readonly fallback: NavigateOptions;
  readonly beforeLeave?: () => boolean;
  readonly actions?: ReactNode;
  /** The page has a bar fixed at the foot of the screen (what a `PageFoot` in it holds: the button that saves), over what scrolls: it keeps its place, and the keyboard lifts it. */
  readonly foot?: boolean;
  /** For the body (what is under the head). */
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion() === true;
  const back = useBackTo(fallback);
  const [leaving, setLeaving] = useState(false);
  const page = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);

  const leave = (): void => {
    if (beforeLeave?.() === true) return;
    if (reduce) back();
    else setLeaving(true);
  };

  /* the page is where the person is now: a reader starts at its name (a heading takes the focus with no ring drawn), the way back is the first stop of Tab, and a field that asked for the focus keeps it */
  useEffect(() => {
    const element = page.current;
    if (element !== null && !element.contains(document.activeElement))
      (element.querySelector<HTMLElement>("h1") ?? element).focus({ preventScroll: true });
  }, []);

  useEffect(() => (layer.current === null ? undefined : holdBehind(layer.current)), []);

  /* a tab pressed in the side navigation beside this page asks it first: what would be lost is asked, not dropped */
  useEffect(() => registerLeaveGuard(() => beforeLeave?.() === true), [beforeLeave]);

  /* the body and the foot come in from the right and leave to it together */
  const slide = {
    initial: reduce ? (false as const) : { x: LAYER_SIDE },
    animate: leaving
      ? { x: LAYER_SIDE, transition: { duration: 0.15, ease: "easeIn" as const } }
      : { x: 0, transition: { duration: reduce ? 0 : 0.2, ease: "easeOut" as const } },
  };

  return (
    <LeaveContext value={leave}>
      <FootContext value={bar}>
        <div
          ref={layer}
          data-scroll-restoration-id="page"
          className={cx(
            "fixed inset-0 rail:left-rail z-40 overflow-x-clip overflow-y-auto overscroll-contain bg-background ",
            foot === true
              ? "[scroll-padding-bottom:calc(var(--spacing-footbar)+var(--spacing-page)+env(safe-area-inset-bottom))]"
              : "[scroll-padding-bottom:calc(var(--spacing-page)+env(safe-area-inset-bottom))]",
            leaving && "pointer-events-none",
          )}
        >
          <main
            ref={page}
            tabIndex={-1}
            className={cx(
              "mx-auto w-full max-w-md outline-none",
              foot === true
                ? "flex min-h-dvh flex-col"
                : "pb-[calc(var(--spacing-page)*2+env(safe-area-inset-bottom))]",
            )}
          >
            <AppBar title={title} backLabel={m.common_back()} onBack={leave} actions={actions} />
            <motion.div
              data-form-scope=""
              {...slide}
              onAnimationComplete={() => {
                if (leaving) back();
              }}
              className={cx(
                "flex flex-col gap-4 px-page pt-formtop",
                foot === true && "flex-1 pb-6",
                className,
              )}
            >
              {children}
            </motion.div>
            {foot === true && (
              <motion.div
                {...slide}
                ref={setBar}
                className="sticky bottom-0 z-10 border-t border-border bg-background px-page pt-2 pb-[calc(var(--spacing-page)+env(safe-area-inset-bottom))] empty:hidden"
              />
            )}
          </main>
        </div>
      </FootContext>
    </LeaveContext>
  );
}
