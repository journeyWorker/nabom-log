import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "../lib/classes/index.ts";
import { IconArrowLeft, IconClose } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";
import { Pressable } from "./button.tsx";
import { StatusBubble, StatusSlot } from "./status-slot.tsx";

/** The element that scrolls what `element` stands in: the nearest ancestor that scrolls up and down, else the window. */
const scrollerOf = (element: HTMLElement): HTMLElement | Window => {
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") return node;
  }
  return window;
};

/** Whether what the bar stands over has been scrolled at all: the rule under the bar shows from the first pixel. */
function useScrolled(bar: React.RefObject<HTMLElement | null>): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const element = bar.current;
    if (element === null) return undefined;
    const scroller = scrollerOf(element);
    const read = (): void =>
      setScrolled((scroller instanceof Window ? scroller.scrollY : scroller.scrollTop) > 0);
    read();
    scroller.addEventListener("scroll", read, { passive: true });
    return () => scroller.removeEventListener("scroll", read);
  }, [bar]);
  return scrolled;
}

/** The room a focused field keeps clear above it: the head as tall as it is (the safe area changes it) and 16px. */
const CLEAR_ABOVE = 16;

/** Keeps what takes the focus out from under the head: the scroller's `scroll-padding-top` follows the head's height. */
function useScrollClearance(bar: React.RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = bar.current;
    if (element === null || typeof ResizeObserver === "undefined") return undefined;
    const scroller = scrollerOf(element);
    const target = "style" in scroller ? scroller : document.documentElement;
    const before = target.style.scrollPaddingTop;
    const follow = (): void => {
      target.style.scrollPaddingTop = `${element.getBoundingClientRect().height + CLEAR_ABOVE}px`;
    };
    follow();
    const watch = new ResizeObserver(follow);
    watch.observe(element);
    return () => {
      watch.disconnect();
      target.style.scrollPaddingTop = before;
    };
  }, [bar]);
}

/**
 * The head of every screen: a bar fixed at the top of what scrolls (`sticky`), 56px and the phone's top safe area tall,
 * square and flat on the screen's own colour, with a rule under it once the content has moved under it. Nothing
 * else is drawn on it: the name in the device's own face, the status slot and the controls. The head is as tall as it
 * is whatever the device says (it is 56px and grows with a name of two lines): the status has its own 44px place in it (`StatusSlot`, between the name and the
 * controls, empty when there is no status), so a status that comes or goes moves nothing, the name's place and
 * the body's included.
 *
 * A screen that opens from a tab has the name large at the left (`actions` at the right). A screen that is entered has
 * the way back at the left, then the name; give it `backLabel` and `onBack`. `actions` is at the right, two at most:
 * a screen that has more groups them (the month's step is one group). The title is a heading of level one.
 */
export function AppBar({
  title,
  titleLabel,
  compact = false,
  backLabel,
  backIcon = "arrow",
  onBack,
  actions,
  below,
  onTitle,
  titleOpens = true,
  scrolled,
  className,
}: {
  /** The name; words that must not be parted across lines may stand in an element of their own (`whitespace-nowrap`). */
  readonly title: ReactNode;
  /** What a reader is told when it is shorter on the screen than whole (`10월` is `2026년 10월`). */
  readonly titleLabel?: string | undefined;
  /** The name of a tab's screen is long (`2025년 10월`): it is set at the size of an entered screen's name and breaks at its space onto two lines (the year over the month), so it is whole in the tightest head (360px) in any face. */
  readonly compact?: boolean;
  readonly backLabel?: string;
  /** The mark of the way out: the arrow of a screen that is entered, or `×` of a page that stands in a column beside another (it closes). */
  readonly backIcon?: "arrow" | "close";
  readonly onBack?: () => void;
  readonly actions?: ReactNode;
  /**
   * Controls that stand at the right end after `actions`, and take a line of their own under them where the head is under
   * 480px wide: a screen gives them here when the person's text is large (over 18px) and one line cannot hold them all.
   * They have that line whether or not they would fit, so `‹ ›` do not move as `오늘` comes and goes.
   */
  readonly below?: ReactNode;
  /** The name is a button (it opens the choice of the month; it takes the day back to its top): the one press on the name. */
  readonly onTitle?: () => void;
  /** The press on the name opens a choice; `false`: it goes somewhere on the screen, and `titleLabel` says where. */
  readonly titleOpens?: boolean;
  /** Whether the content is under the bar, said by a screen whose scroll the bar stands over and not in; left out, the bar looks at what scrolls around it. */
  readonly scrolled?: boolean | undefined;
  readonly className?: string;
}) {
  const bar = useRef<HTMLElement>(null);
  const around = useScrolled(bar);
  useScrollClearance(bar);
  const back = onBack !== undefined && backLabel !== undefined;
  return (
    <header
      ref={bar}
      data-slot="app-bar"
      data-scrolled={(scrolled ?? around) ? "" : undefined}
      className={cx(
        "pt-safe sticky top-0 z-10 shrink-0 rounded-none border-b border-transparent bg-background transition-colors duration-fast ease-out data-scrolled:border-border motion-reduce:transition-none",
        below !== undefined && "@container/bar",
        className,
      )}
    >
      {/* 8px at both ends where a control stands at the edge (the way back, the month's well, the gear): the same inset on every screen */}
      <div
        className={cx(
          "flex min-h-appbar items-center gap-1 pr-2",
          back ? "pl-2" : "pl-margin",
          below !== undefined && "@max-[480px]/bar:flex-wrap @max-[480px]/bar:gap-y-0",
        )}
      >
        {back && (
          <IconButton
            variant="ghost"
            label={backLabel}
            onClick={onBack}
            /* a move between two screens that have the arrow in one place leaves the head standing (`app/router.tsx`) */
            data-way-back={backIcon === "arrow" ? "" : undefined}
          >
            {backIcon === "close" ? <IconClose size={24} /> : <IconArrowLeft size={24} />}
          </IconButton>
        )}
        <h1
          tabIndex={-1}
          aria-label={titleLabel}
          className={cx(
            "min-w-0 font-sans font-bold text-foreground outline-none",
            back || compact ? "text-title" : "text-display",
            // a name is two lines at a space, never cut: the widest face a phone has (Noto Sans CJK) is wider than the one the head was drawn with, a head at 205px (the page zoomed to 200%) has little room, and a name cut says nothing
            compact ? "leading-5 break-keep" : "py-1 leading-tight break-keep",
          )}
        >
          {onTitle === undefined ? (
            title
          ) : (
            <Pressable
              onClick={onTitle}
              aria-haspopup={titleOpens ? "dialog" : undefined}
              aria-label={titleOpens ? undefined : titleLabel}
              className="rounded-chip px-1 text-left"
            >
              {title}
            </Pressable>
          )}
        </h1>
        <StatusBubble />
        <StatusSlot />
        {below === undefined ? (
          actions
        ) : (
          <div className="flex shrink-0 items-center @max-[480px]/bar:contents">
            <div className="@max-[480px]/bar:ml-auto">{actions}</div>
            <span aria-hidden className="hidden w-full @max-[480px]/bar:block" />
            <div className="@max-[480px]/bar:ml-auto">{below}</div>
          </div>
        )}
      </div>
    </header>
  );
}
