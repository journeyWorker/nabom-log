import { InstallGuide } from "~/features/install-guide/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useKeyboardUp } from "~/shared/lib/window/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import type { DayArrangement } from "../../model/use-day-arrangement.ts";
import { WeekHead } from "./week-head.tsx";
import { WeekStrip } from "./week-strip.tsx";

/** A window the soft keyboard leaves lower than this has no room for the head of the day and a line: the head folds while it is up. */
const TOO_LOW_TO_TYPE = 480;

/**
 * The keyboard was the person's doing: in a low window the head and the week over the rows fold away in 200ms for the line
 * that is written, and come back with it. On a phone they do not: the week scrolls with the day, and folding what is over
 * the line would slide it.
 */
const useFoldsForTyping = (arrangement: DayArrangement): boolean => {
  const typing = useKeyboardUp();
  return typing && arrangement !== "phone" && window.innerHeight < TOO_LOW_TO_TYPE;
};

/** The head of the day tab: the week, named and stepped. On a phone the day goes by under it, and it says which. */
export function DayHead({
  date,
  today,
  onGo,
  onStep,
  arrangement,
  datePassed,
  scrolled,
  onTop,
}: {
  readonly date: LocalDate;
  readonly today: LocalDate;
  readonly onGo: (target: LocalDate) => void;
  /** A week before (`-1`) or after (`1`). */
  readonly onStep: (by: -1 | 1) => void;
  readonly arrangement: DayArrangement;
  /** The date line has gone by. */
  readonly datePassed: boolean;
  /** Something of the day has gone under the head. */
  readonly scrolled: boolean;
  readonly onTop: () => void;
}) {
  const phone = arrangement === "phone";
  return (
    <Collapse show={!useFoldsForTyping(arrangement)} duration="base">
      <WeekHead
        date={date}
        today={today}
        onGo={onGo}
        onStep={onStep}
        passed={phone && datePassed}
        scrolled={phone ? scrolled : undefined}
        onTop={onTop}
      />
    </Collapse>
  );
}

/**
 * The week's seven days, pressed to open one or to put a to-do in hand on it. Where the list alone scrolls (`asIs`) the
 * offer of the home screen stands over them; elsewhere it is the day's last line (`DayPage`).
 */
export function DayWeek({
  date,
  turning,
  onGo,
  onStep,
  arrangement,
  over,
  onPlace,
}: {
  readonly date: LocalDate;
  /** Another day was asked for and is not drawn yet. */
  readonly turning: boolean;
  readonly onGo: (target: LocalDate) => void;
  readonly onStep: (by: -1 | 1) => void;
  readonly arrangement: DayArrangement;
  /** The day a carried row is over. */
  readonly over?: LocalDate | undefined;
  /** A to-do is in hand: a press on a day puts it there with no time. */
  readonly onPlace?: ((date: LocalDate) => void) | undefined;
}) {
  return (
    <Collapse show={!useFoldsForTyping(arrangement)} duration="base">
      {arrangement === "asIs" && <InstallGuide className="shrink-0 px-margin pt-2" />}
      <WeekStrip
        date={date}
        turning={turning}
        onPick={onGo}
        onStep={onStep}
        over={over}
        onPlace={onPlace}
      />
    </Collapse>
  );
}
