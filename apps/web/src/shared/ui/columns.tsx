import type { ReactNode } from "react";
import { cx } from "../lib/classes/index.ts";

/**
 * The frame of a screen that has more than one column (docs/design/service-v3/07-responsive.md 2.2). It is the same
 * elements at every width and only its style changes, so what a person was writing, how far a column was scrolled and
 * what was open are still there when the window is folded, unfolded or turned:
 *
 * - under 600px, or under 480px tall: one column. The main one is shown; the side one only while `sideOpen` (a screen
 *   that was opened on the side is the whole screen when folded, and its `×` is its way back);
 * - from 600px (`from="expanded"`: 840px): two columns of one half each; from 840px the side one is 360 to 400px and the main one has what is left;
 * - from 1200px: three, the `lead` one 320px, the main one what is left, the side one 360 to 400px.
 *
 * The columns are as tall as the window less the room the tab bar keeps and the room the shell keeps over the heads
 * (`--spacing-head-room`, the same over every tab's head; the shell adds both back around them, so the window itself
 * does not scroll). `flex-none` is what lets the height count: a flex item that grows takes its content's height.
 * The window's edge and the columns are 24px apart. Each column has its own head and scrolls on its own (a column
 * is a scroller from two columns on), and a line of text, a field or a button in one stops at 560px. The main column
 * stops there too, and the columns stand together in the middle of the window: no empty band between a 560px column
 * and the one beside it. The side column is
 * there whatever is open when `sideAlways` (the day's list of things not yet put on a day); when it is not, it is only
 * there while `sideOpen`, and the others share the room it leaves (a calendar with no day opened beside it).
 */
const TWO = {
  frame:
    "two:h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom)-var(--spacing-head-room))] two:flex-none two:flex-row two:justify-center two:gap-6 two:overflow-hidden two:px-6",
  main: "two:h-full two:overflow-y-auto",
  mainShut: "hidden two:flex",
  inner: "two:min-h-0",
  narrow: "two:max-w-[560px]",
  wide: "two:max-w-none",
  sideShown:
    "two:flex two:h-full two:flex-1 two:basis-0 two:overflow-y-auto expanded:w-[clamp(360px,32vw,400px)] expanded:flex-none expanded:basis-auto",
  sideHidden: "two:hidden",
  sideInner: "two:min-h-0 two:max-w-[560px]",
} as const;

/** The same frame that begins at 840px: from 600 to 839px the screen is one column, as under 600px. */
const EXPANDED = {
  frame:
    "expanded:h-[calc(100dvh-var(--bar-room,0px)-env(safe-area-inset-bottom)-var(--spacing-head-room))] expanded:flex-none expanded:flex-row expanded:justify-center expanded:gap-6 expanded:overflow-hidden expanded:px-6",
  main: "expanded:h-full expanded:overflow-y-auto",
  mainShut: "hidden expanded:flex",
  inner: "expanded:min-h-0",
  narrow: "expanded:max-w-[560px]",
  wide: "expanded:max-w-none",
  sideShown:
    "expanded:flex expanded:h-full expanded:flex-1 expanded:basis-0 expanded:overflow-y-auto expanded:w-[clamp(360px,32vw,400px)] expanded:flex-none expanded:basis-auto",
  sideHidden: "expanded:hidden",
  sideInner: "expanded:min-h-0 expanded:max-w-[560px]",
} as const;

export function Columns({
  lead,
  side,
  sideOpen = false,
  sideAlways = true,
  wide = false,
  from = "two",
  children,
}: {
  /** The column at the left of the main one, from 1200px (the small calendar, the list). Not drawn under that. */
  readonly lead?: ReactNode;
  /** The column at the right of the main one: what was opened (a plan, a to-do), or what is put beside the main one. */
  readonly side?: ReactNode;
  /** What is in the side column was opened: it is shown under 600px too, instead of the main one. */
  readonly sideOpen?: boolean;
  /** The side column is there from 600px whether or not something is open. */
  readonly sideAlways?: boolean;
  /** The main column is not held to 560px: a month grid has cells wide enough to write in. */
  readonly wide?: boolean;
  /** Where the second column begins: `two` is 600px, `expanded` is 840px (below it the screen is one column, and what is opened is the whole screen). */
  readonly from?: "two" | "expanded";
  /** The main column. */
  readonly children: ReactNode;
}) {
  const sideShown = sideOpen || sideAlways;
  const at = from === "expanded" ? EXPANDED : TWO;
  return (
    <div
      data-slot="columns"
      data-side={sideOpen ? "open" : undefined}
      className={cx("flex flex-1 flex-col", at.frame)}
    >
      {lead !== undefined && (
        <div
          data-slot="column-lead"
          className="hidden three:block three:h-full three:w-80 three:flex-none three:overflow-y-auto"
        >
          {lead}
        </div>
      )}
      <div
        data-slot="column-main"
        className={cx(
          "flex min-w-0 flex-1 flex-col",
          at.main,
          !wide && at.narrow,
          sideOpen && at.mainShut,
        )}
      >
        <div
          className={cx(
            "mx-auto flex w-full max-w-md flex-1 flex-col",
            at.inner,
            wide ? at.wide : at.narrow,
          )}
        >
          {children}
        </div>
      </div>
      {side !== undefined && (
        <div
          data-slot="column-side"
          className={cx(
            "min-w-0 flex-col",
            sideOpen ? "flex" : "hidden",
            sideShown ? at.sideShown : at.sideHidden,
          )}
        >
          {/* the side column is the screen's body: the app's open frame holds it empty, and what comes into it fades in once (`data-arrive`, `index.css`) */}
          <div
            data-arrive
            className={cx("mx-auto flex w-full max-w-md flex-1 flex-col", at.sideInner)}
          >
            {side}
          </div>
        </div>
      )}
    </div>
  );
}
