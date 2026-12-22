import { useRouter, type NavigateOptions } from "@tanstack/react-router";
import { motion, useIsPresent, type MotionStyle } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { m } from "../i18n/index.ts";
import { cx } from "../lib/classes/index.ts";
import {
  ESCAPE_RANK,
  useEscape,
  useVisibleArea,
  useWindowClass,
  useWindowHeight,
} from "../lib/window/index.ts";
import { screenAt, useBackTo } from "../lib/history/index.ts";
import { AppBar } from "./app-bar.tsx";
import { useFocusReturn } from "./focus-return.ts";
import { DURATIONS, EASES, useReducedMotion } from "./motion/index.ts";
import { usePageSlide } from "./motion/page-slide.ts";

/**
 * What the pages open now keep inert, with how many hold each (a page over a page): an element that was inert before
 * any page came (`own` false) is left as it was.
 */
const held = new Map<Element, { count: number; own: boolean; hidden: string | null }>();

/**
 * What stays reachable behind the page: the layers (a bottom sheet) and the toasts that mark their portal on `<body>` for
 * themselves, and the side navigation (it stands beside the page, not behind it: a tab pressed there is a move of the
 * router, which the page's question catches as it catches every way out, `useLeaveAsk`).
 */
const LEFT_ALONE = "[data-top-layer], [data-side-nav]";

/**
 * Makes all that is behind `page` inert (the screen it covers and the tab bar): every sibling of it and of each of its
 * ancestors up to `<body>`, so Tab goes round inside the page and a reader does not walk on behind it. Returns the
 * way to undo it. A screen that is drawn behind after the page (the page was opened by its address, and the day under
 * it is still being read) is held as soon as it is there: one `<main>` is all that a reader finds.
 */
function holdBehind(page: HTMLElement): () => void {
  const mine = new Set<Element>();
  const sweep = (late: boolean): void => {
    for (let node: HTMLElement = page; node !== document.body;) {
      const parent = node.parentElement;
      if (parent === null) break;
      for (const sibling of parent.children) {
        if (sibling === node || sibling.matches(LEFT_ALONE)) continue;
        const screen = sibling.matches("main") || sibling.querySelector("main") !== null;
        /* what comes later is held only when it is a screen (it has a main): a dialog or a menu that the page opens is not */
        if (late && !screen && !mine.has(sibling)) continue;
        if (!mine.has(sibling)) {
          const was = held.get(sibling);
          if (was === undefined)
            held.set(sibling, {
              count: 1,
              own: !sibling.hasAttribute("inert"),
              hidden: sibling.getAttribute("aria-hidden"),
            });
          else was.count += 1;
          // inert takes it out of Tab and of what a reader walks
          sibling.setAttribute("inert", "");
          mine.add(sibling);
        }
        // what holds a main (the day behind) says it to a reader that looks at the tree too: the window has the one main, the page's
        if (sibling.getAttribute("aria-hidden") !== "true" && screen)
          sibling.setAttribute("aria-hidden", "true");
      }
      node = parent;
    }
  };
  sweep(false);
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (frame === 0)
      frame = requestAnimationFrame(() => {
        frame = 0;
        sweep(true);
      });
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const sibling of mine) {
      const was = held.get(sibling);
      if (was === undefined) continue;
      was.count -= 1;
      if (was.count > 0) continue;
      held.delete(sibling);
      if (was.own) sibling.removeAttribute("inert");
      if (was.hidden === null) sibling.removeAttribute("aria-hidden");
      else sibling.setAttribute("aria-hidden", was.hidden);
    }
  };
}

const LeaveContext = createContext<(() => boolean) | undefined>(undefined);

/**
 * What the body of the page asks before the page's own ways out (the head's back, `usePageBack()`) leave it: set by
 * `useLeaveAsk`, it returns true when it has put its question to the person and the page stays.
 */
export const AskContext = createContext<{ current: (() => boolean) | undefined } | undefined>(
  undefined,
);

/** Where `PageFoot` puts what it is given: the foot bar of the page it is in (none when the page has no foot). */
const FootContext = createContext<HTMLElement | null>(null);

/**
 * What stands in the foot bar of the `PageShell` it is in (`foot`): drawn where it is written, so it has the state of the
 * form it belongs to, and placed in the bar, which is fixed at the bottom of the screen. A button there that belongs to
 * a form of the body (`form="id"`) is that form's button: its wait locks the form.
 */
export function PageFoot({ children }: { readonly children: ReactNode }) {
  const bar = useContext(FootContext);
  const present = useIsPresent();
  return bar === null || !present ? null : createPortal(children, bar);
}

/**
 * The way out of the page the component is in (it is in a `PageShell`): what Cancel, a saved write and a deleted row
 * call. It plays the page's exit, then goes back to where the page was opened from (`useBackTo`). It says whether the
 * page goes: it stays when its body asked first (`useLeaveAsk`) or `beforeLeave` took the way out.
 */
export function usePageBack(): () => boolean {
  const leave = useContext(LeaveContext);
  if (leave === undefined) throw new Error("usePageBack is used inside a PageShell");
  return leave;
}

/**
 * A screen of its own, for what is written or changed over several fields: the head (a way back and the name), the
 * body at the width of the phone column, and room under it. From 600px it is a dialog in the middle of the window (560px
 * wide, 80% of the height at most, over the scrim) and not the whole screen: the same element, drawn by style alone. Put the button that saves at the foot of the form, in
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
 * `placement="side"` is for a page that a screen lays out in a column of its own (the plan beside the day): from 600px it is
 * that column's content, in the flow and not over the window, with `×` (not the way back) at its head, and what is
 * behind it is not held; under 600px it is the whole screen as every page is. It is the same elements at both, so what was
 * typed and how far it was scrolled are still there when the window is folded or unfolded.
 *
 * `placement="window"` is the whole window at every width (a flow that is a place of its own, the look back): from 600px
 * the paper is the window's and the content stands in the middle at 560px, not in a dialog over a scrim. `stepBack` lets
 * such a flow take the head's way back for its own steps. Esc leaves it at every width as its `×` leaves it, before
 * anything of the screen behind it (the chain's `layer`, D107; J-5 of the design review of 2026.12.02-7).
 *
 * `foot` is a bar that stays at the bottom edge of the screen, above the keyboard, whatever is scrolled (a form's `저장`);
 * what is in it is put there by a `PageFoot`, and the bar is not drawn while it holds nothing.
 *
 * `fallback` is where the way back goes when the page was opened by its address and nothing is behind it.
 * The head's back and `usePageBack()` first let the body ask what would be lost (`useLeaveAsk`), then `beforeLeave`: when
 * it returns true it took the way out its own way (a form over a list goes back to the list) and the page stays.
 */
export function PageShell({
  title,
  titleLabel,
  fallback,
  beforeLeave,
  actions,
  foot,
  keyboardFree,
  stepBack,
  placement = "screen",
  sideLabel,
  className,
  children,
}: {
  readonly title: ReactNode;
  /** What a reader is told when the head says it shorter than whole (`12/31` is `12월 31일 수요일`). */
  readonly titleLabel?: string;
  readonly fallback: NavigateOptions;
  readonly beforeLeave?: () => boolean;
  readonly actions?: ReactNode;
  /** The page has a bar fixed at the foot of the screen (what a `PageFoot` in it holds: the button that saves), over what scrolls: it keeps its place, and the keyboard lifts it. */
  readonly foot?: boolean;
  /** `side`: from 600px the page stands in the column the screen laid out for it, not over the window. */
  readonly placement?: "screen" | "side" | "window";
  /**
   * With `foot`: the page is at least as tall as the window without the soft keyboard, not only as what is seen of it.
   * What it holds is laid out on that height while a keyboard comes or goes (a step with no field, drawn as the keyboard
   * of the step before goes: the look back's emotion, D132), and it scrolls under the keyboard instead of shrinking.
   */
  readonly keyboardFree?: boolean;
  /** The head's way back is asked first: when it returns true it went back a step of its own (a flow of steps) and the page stays; otherwise the page is left as the way back leaves it. The browser's back and `usePageBack()` leave whatever it says. */
  readonly stepBack?: () => boolean;
  /** The name of the column the page stands in (an `aside`) when it is laid out beside the screen's own page, from 600px. */
  readonly sideLabel?: string;
  /** For the body (what is under the head). */
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const router = useRouter();
  const back = useBackTo(fallback);
  const { columns } = useWindowClass();
  const { height } = useVisibleArea();
  const ownHeight = useWindowHeight();
  const inline = placement === "side" && columns >= 2;
  /* a page beside the screen's own is not the window's main one: it is what that is about. The element stays the same when the window folds or unfolds, so what was typed in it is kept: only its role changes */
  const Page = placement === "side" ? "div" : "main";
  /* the screen the page was on when it began to leave (`screenAt`); none while it stays */
  const [leftFrom, setLeftFrom] = useState<string>();
  const leaving = leftFrom !== undefined;
  const page = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const ask = useRef<(() => boolean) | undefined>(undefined);

  const leave = (): boolean => {
    if (ask.current?.() === true || beforeLeave?.() === true) return false;
    const here = screenAt(router.history);
    setLeftFrom((from) => from ?? here);
    return true;
  };

  /* the exit has played: the way back is taken only while the history is still on the screen it began to leave. A person
     who has moved since (the phone's back, a tab, another row) is where they went; a page that is still there after it
     (one in a column, drawn over the next row) comes back */
  const gone = (): void => {
    if (screenAt(router.history) === leftFrom) back();
    else if (present) setLeftFrom(undefined);
  };

  /* A page taking over the window restores its opener; a side page does not trap focus. */
  const returnFocus = useFocusReturn(!inline, layer);
  const giveBack = useRef(returnFocus);
  giveBack.current = returnFocus;
  /* the page is where the person is now: a reader starts at its name (a heading takes the focus with no ring drawn), the way back is the first stop of Tab, and a field that asked for the focus keeps it */
  useEffect(() => {
    const element = page.current;
    if (element !== null && !element.contains(document.activeElement))
      (element.querySelector<HTMLElement>("h1") ?? element).focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const surface = layer.current;
    if (surface === null || inline || !present) return undefined;
    const letGo = holdBehind(surface);
    return () => {
      letGo();
      const active = document.activeElement;
      const closingQuestion = active?.closest('[role="alertdialog"][data-state="closed"]');
      if (
        active === null ||
        active === document.body ||
        surface.contains(active) ||
        closingQuestion != null
      )
        giveBack.current(new Event("close"));
    };
  }, [inline, present]);

  /* beside the screen's own page (from 600px) Esc leaves it as its × does, as Esc leaves a page that stands as a dialog
     (the app shell's): the keyboard alone gets out of it (J-7 of the design review of 2026.12.02-3). What is open over it
     (a sheet, a question), a carried row and a to-do in hand come first (the chain, D107) */
  useEscape(ESCAPE_RANK.side, inline && present, () => {
    if (stepBack?.() !== true) leave();
  });
  /* a page over the window (the whole screen on a phone, a dialog over the scrim from 600px, a place of its own like the
     look back) leaves with Esc as its head's way out leaves it (the whole page, not a step), asking first what would be
     lost: what is behind it is held, so it comes before all of that, the dialog under it included (one Esc, one level:
     J-7 of the design review of 2026.12.02-7 round 2, D107) */
  useEscape(ESCAPE_RANK.layer, !inline && present, () => void leave());

  const slide = usePageSlide(inline, reduce, leaving, gone);
  const windowStyle: MotionStyle & { "--visible-height": string; "--window-height"?: string } = {
    "--visible-height": height === undefined ? "100dvh" : `${height}px`,
    ...(keyboardFree === true && ownHeight > 0 ? { "--window-height": `${ownHeight}px` } : {}),
  };

  return (
    <LeaveContext value={leave}>
      <AskContext value={ask}>
        <FootContext value={bar}>
          {/* The visual viewport keeps the page and its scroll above the iOS keyboard. */}
          <motion.div
            ref={layer}
            inert={!present}
            aria-hidden={!present || undefined}
            initial={inline ? false : { opacity: 0 }}
            animate={{
              opacity: 1,
              transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
            }}
            exit={{
              opacity: 0,
              transition: {
                duration: reduce ? DURATIONS.instant : DURATIONS.fast,
                ease: EASES.exit,
              },
            }}
            data-scroll-restoration-id="page"
            /* from 600px a page over the window stands on the scrim: a dialog it is opened over lets its own go (C-25) */
            data-scrim={placement === "screen" ? "" : undefined}
            style={windowStyle}
            className={cx(
              "fixed inset-x-0 top-0 rail:left-rail z-40 h-(--visible-height) overflow-x-clip overflow-y-auto overscroll-contain bg-background",
              placement === "side"
                ? "two:static two:z-auto two:flex two:h-auto two:flex-1 two:flex-col two:overflow-x-clip two:overflow-y-visible two:bg-transparent"
                : placement === "window"
                  ? ""
                  : "two:flex two:items-center two:justify-center two:overflow-hidden two:bg-stage-overlay",
              foot === true
                ? "[scroll-padding-bottom:calc(var(--spacing-footbar)+var(--space-margin)+env(safe-area-inset-bottom))]"
                : "[scroll-padding-bottom:calc(var(--space-margin)+env(safe-area-inset-bottom))]",
              leaving && "pointer-events-none",
            )}
          >
            <Page
              ref={(element: HTMLElement | null) => {
                page.current = element;
              }}
              tabIndex={-1}
              {...(placement === "side"
                ? {
                    role: inline ? "complementary" : "main",
                    "aria-label": inline ? sideLabel : undefined,
                  }
                : {})}
              className={cx(
                "mx-auto w-full max-w-md outline-none two:max-w-[560px]",
                placement === "side"
                  ? "two:flex-1"
                  : placement === "window"
                    ? ""
                    : "two:max-h-[80dvh] two:overflow-y-auto two:rounded-sheet two:bg-background two:shadow-xl two:ring-1 two:ring-modal-edge",
                foot === true
                  ? cx(
                      "flex flex-col",
                      keyboardFree === true && ownHeight > 0
                        ? "min-h-[max(var(--visible-height),var(--window-height))]"
                        : "min-h-(--visible-height)",
                      placement !== "window" && "two:min-h-0",
                    )
                  : "pb-[calc(var(--space-margin)*2+env(safe-area-inset-bottom))]",
              )}
            >
              <AppBar
                title={title}
                titleLabel={titleLabel}
                backLabel={inline ? m.common_close() : m.common_back()}
                backIcon={inline ? "close" : "arrow"}
                onBack={() => {
                  if (stepBack?.() !== true) leave();
                }}
                actions={actions}
              />
              <motion.div
                data-form-scope=""
                data-arrive
                style={slide}
                className={cx(
                  "flex flex-col gap-4 px-margin pt-formtop",
                  foot === true && "flex-1 pb-6",
                  className,
                )}
              >
                {children}
              </motion.div>
              {foot === true && (
                <motion.div
                  data-arrive
                  style={slide}
                  ref={setBar}
                  className="sticky bottom-0 z-10 border-t border-border bg-background px-margin pt-2 pb-[calc(var(--space-margin)+env(safe-area-inset-bottom))] empty:hidden"
                />
              )}
            </Page>
          </motion.div>
        </FootContext>
      </AskContext>
    </LeaveContext>
  );
}
