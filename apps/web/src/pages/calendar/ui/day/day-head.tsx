import { InstallGuide } from "~/features/install-guide/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useKeyboardUp } from "~/shared/lib/window/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { WeekHead } from "./week-head.tsx";
import { WeekStrip } from "./week-strip.tsx";

/** A window the soft keyboard leaves lower than this has no room for the head of the day and a line: the head folds while it is up. */
const TOO_LOW_TO_TYPE = 480;

/**
 * The head of the day tab: the week, named and stepped; the offer of the home screen on the app's first screen, closed
 * with one press; the week's seven days, pressed to open one or to put a to-do in hand on it. The keyboard was the
 * person's doing: in a low window the head folds away in 200ms for the line that is written, and comes back with it.
 */
export function DayHead({
  date,
  today,
  onGo,
  over,
  onPlace,
}: {
  readonly date: LocalDate;
  readonly today: LocalDate;
  readonly onGo: (target: LocalDate) => void;
  /** The day a carried row is over. */
  readonly over?: LocalDate | undefined;
  /** A to-do is in hand: a press on a day puts it there with no time. */
  readonly onPlace?: ((date: LocalDate) => void) | undefined;
}) {
  const folded = useKeyboardUp() && window.innerHeight < TOO_LOW_TO_TYPE;
  return (
    <Collapse show={!folded} opens={0.2} closes={0.2}>
      <WeekHead date={date} today={today} onGo={onGo} />
      <InstallGuide className="shrink-0 px-page pt-2" />
      <WeekStrip date={date} onPick={onGo} over={over} onPlace={onPlace} />
    </Collapse>
  );
}
