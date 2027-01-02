import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useLayoutEffect, useRef, type ReactElement } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { useKeyboardUp } from "~/shared/lib/window/index.ts";
import {
  IconCalendar,
  IconDay,
  IconPhoto,
  IconSprout,
  IconTodo,
  type ArtProps,
} from "~/shared/ui/art/index.ts";
import { DURATIONS, EASES, GlideMark, useReducedMotion } from "~/shared/ui/motion/index.ts";
import { TABS, type Tab, type TabId } from "../model/tabs.ts";
import { type TabState } from "../model/use-tabs.ts";
import { SettingsLink } from "./settings-link.tsx";

const ICONS: Readonly<Record<TabId, (props: ArtProps) => ReactElement>> = {
  calendar: IconCalendar,
  day: IconDay,
  todo: IconTodo,
  growth: IconSprout,
  album: IconPhoto,
};

/** The distance of the bar from the screen's foot and the 16px a screen's last line keeps above it (`--spacing-bar-room`). */
const BAR_CLEARANCE = 12 + 16;

/**
 * One destination, in the bar and in the side navigation. The name is always there next to its icon; the tab that
 * stands is told by its face (the pill, which is green, and glides to the tab that is pressed: `GlideMark`) and by its
 * name in the heaviest weight, and a reader is told `aria-current`. Its target is the whole pill: 44px at least in both
 * directions. The pill is under the tabs, so a tab is positioned (`relative`) to draw over it.
 *
 * Pressed, it sinks to 0.95 (`RoundAction`), and one that is not lit shows the face the pointer shows (`Item`). Both
 * come and go with no transition on the way down: the screen that the press opens can keep the page busy from the next
 * frame on, and a face half come would stay half come for as long.
 */
function TabLink({
  tab,
  lit,
  onPress,
  className,
}: {
  readonly tab: Tab;
  readonly lit: boolean;
  readonly onPress: (tab: Tab) => void;
  readonly className: string;
}) {
  const Icon = ICONS[tab.id];
  return (
    <Link
      to={tab.root}
      aria-current={lit ? "page" : undefined}
      onClick={(event) => {
        event.preventDefault();
        onPress(tab);
      }}
      data-glide={lit ? "" : undefined}
      className={cx(
        "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-caption break-keep transition-colors duration-100 ease-out active:scale-95 active:transition-none motion-reduce:transition-none",
        lit
          ? "font-extrabold text-foreground"
          : "font-bold text-muted-foreground hover:bg-tile active:bg-tile",
        className,
      )}
    >
      <Icon size={22} />
      <span>{tab.name()}</span>
    </Link>
  );
}

/**
 * The tabs under a phone's screen: a white pill that floats 12px from the sides and the foot (and above the safe
 * area), parted from the content by its shadow and not by a line. It is as tall as 64px and grows when the text of the
 * device is larger, so a name is never cut. Content goes on behind it; every screen's last line keeps `--bar-room`
 * clear, which this bar measures and tells the page (`pb-bar-room`).
 */
/**
 * How many bars tell the page their room now. The app's first frame and the shell each draw a bar, and the one gives way
 * to the other in one commit: the room is taken away only once that commit is over and no bar tells it, so a screen that
 * measures its height in between (the calendar's weeks) sees the room the bar keeps, not none, and is not put again a
 * frame later (D40).
 */
let telling = 0;

function Bar({
  tabs,
  still = false,
  covered = false,
}: {
  readonly tabs: TabState;
  readonly still?: boolean;
  /** A dialog stands over the screen: the bar cannot be pressed. */
  readonly covered?: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const typing = useKeyboardUp();
  const hidden = !tabs.shown || typing;
  const present = useIsPresent();
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const element = bar.current;
    const root = document.documentElement;
    if (element === null || hidden || still || !present) {
      root.style.removeProperty("--bar-room");
      return undefined;
    }
    const tell = (): void =>
      root.style.setProperty(
        "--bar-room",
        `${Math.max(element.offsetHeight, 64) + BAR_CLEARANCE}px`,
      );
    telling += 1;
    tell();
    const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(tell);
    watch?.observe(element);
    return () => {
      watch?.disconnect();
      telling -= 1;
      queueMicrotask(() => {
        if (telling === 0) root.style.removeProperty("--bar-room");
      });
    };
  }, [hidden, still, present]);
  return (
    <motion.nav
      aria-label={m.common_tab_bar()}
      inert={hidden || covered || !present}
      aria-hidden={!present || undefined}
      initial={{ opacity: 0 }}
      animate={{
        opacity: hidden && !still ? 0 : 1,
        transition: {
          duration: hidden ? DURATIONS.fast : reduce ? DURATIONS.fast : DURATIONS.base,
          ease: hidden ? EASES.exit : EASES.enter,
        },
      }}
      exit={{
        opacity: 0,
        transition: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
      }}
      data-hidden={hidden ? "" : undefined}
      className={cx(
        "pointer-events-none flex justify-center transition-[translate] duration-base motion-reduce:transition-none",
        still
          ? "relative"
          : "fixed inset-x-0 bottom-0 px-tabbar-inset pb-[calc(var(--spacing-tabbar-inset)+env(safe-area-inset-bottom))]",
        // away from a screen that is written on: 90px down and out in 200ms (ease-in), over the form's paper while it goes; back 100ms after the form is gone (visual-v4 02-motion 5.1)
        hidden && !still
          ? cx("z-45 duration-fast ease-in", !reduce && "translate-y-[90px]")
          : cx(!still && "z-30", "translate-y-0 delay-100 ease-enter motion-reduce:delay-0"),
      )}
    >
      <div
        ref={bar}
        className="pointer-events-auto relative flex min-h-tabbar w-full max-w-tabbar-max items-stretch rounded-full bg-card p-1.5 shadow-float"
      >
        <GlideMark target="[data-glide]" className="bg-selected rounded-full" />
        {TABS.map((tab) => (
          <TabLink
            key={tab.id}
            tab={tab}
            lit={tabs.lit === tab.id}
            onPress={tabs.press}
            className="min-h-11 flex-1 px-1 py-1"
          />
        ))}
      </div>
    </motion.nav>
  );
}

/**
 * The tabs beside a wide screen (840px and more): the same five, in the same order, in a column 80px wide that is a
 * white face with the same shadow. Nothing is drawn under it: the screen starts at its edge (`pl-rail`). It is never
 * covered: a dialog's scrim starts at its edge, so it is pressed beside a dialog as beside a form (app.layout.19).
 */
function Rail({ tabs, still = false }: { readonly tabs: TabState; readonly still?: boolean }) {
  const present = useIsPresent();
  const reduce = useReducedMotion();
  return (
    <motion.nav
      aria-label={m.common_tab_bar()}
      inert={!present}
      aria-hidden={!present || undefined}
      initial={{ opacity: 0 }}
      animate={{
        opacity: 1,
        transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
      }}
      exit={{
        opacity: 0,
        transition: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
      }}
      data-side-nav=""
      className={cx(
        still ? "relative h-96" : "fixed inset-y-0 left-0 z-30",
        "flex w-rail flex-col items-center gap-2 bg-card pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))] shadow-float",
      )}
    >
      <GlideMark target="[data-glide]" className="bg-selected rounded-full" />
      {TABS.map((tab) => (
        <TabLink
          key={tab.id}
          tab={tab}
          lit={!tabs.gear && tabs.lit === tab.id}
          onPress={tabs.press}
          className="h-15 w-16"
        />
      ))}
      <div className="mt-auto">
        <SettingsLink inRail />
      </div>
    </motion.nav>
  );
}

/**
 * The way between the five tabs: under the screen on a phone, beside it from 840px and in a window under 480px tall.
 * The bar goes away from the screens a person writes on (`hidesBar`) and for as long as the soft keyboard is up (it
 * would stand over the keyboard and take a sixth of the window the field has left); the side navigation stays where it is (the column
 * and the screen do not move when a form opens). `where` is which of the two places this is drawn for: the side
 * navigation comes before the screen in the page (so Tab reaches it first), the bar after it. A fold or a turn that
 * changes which of them stands plays 200ms of the new one coming clear. `covered`: the bar while a dialog stands over the
 * screen (it is under the dialog's scrim; the side navigation never is).
 */
export function Navigation({
  tabs,
  wide,
  where,
  covered = false,
}: {
  readonly tabs: TabState;
  readonly wide: boolean;
  readonly where: "side" | "under";
  readonly covered?: boolean;
}) {
  const mine = wide === (where === "side");
  return (
    <AnimatePresence initial={false}>
      {mine &&
        (wide ? <Rail key="rail" tabs={tabs} /> : <Bar key="bar" tabs={tabs} covered={covered} />)}
    </AnimatePresence>
  );
}

/** The two forms of the tabs where they stand in the flow (the gallery looks at them: the real ones are fixed to the window). */
export function TabsSpecimen({ side, tabs }: { readonly side: boolean; readonly tabs: TabState }) {
  return side ? <Rail tabs={tabs} still /> : <Bar tabs={tabs} still />;
}
