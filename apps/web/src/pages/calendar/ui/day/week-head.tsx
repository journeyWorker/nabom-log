import { useLargeText } from "~/entities/day-record/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { IconArrowUp } from "~/shared/ui/art/index.ts";
import { AppBar, MonthSteps } from "~/shared/ui/index.ts";
import { formatPassedTitle, formatWeekTitle, passedTitleLabel } from "../../model/week.ts";

/**
 * The head of the day tab: the week's name, and the one well pill of the steps to the week before and after with `오늘` when
 * the day is not today. Once the date line has gone by under it (`passed`) it names the day too (`넷째 주 · 22일 화`), and a
 * press on the name goes back to the week's days, the date and the choice of the view: the arrow says so.
 */
export function WeekHead({
  date,
  today,
  onGo,
  onStep,
  passed = false,
  scrolled,
  onTop,
}: {
  readonly date: LocalDate;
  readonly today: LocalDate;
  readonly onGo: (target: LocalDate) => void;
  readonly onStep: (by: -1 | 1) => void;
  readonly passed?: boolean;
  /** The day is under the head; left out where the head stands over nothing that scrolls. */
  readonly scrolled?: boolean | undefined;
  readonly onTop: () => void;
}) {
  const large = useLargeText();
  const steps = (
    <MonthSteps unit="week" away={date !== today} onStep={onStep} onToday={() => onGo(today)} />
  );
  return (
    <AppBar
      title={
        passed ? (
          /* beside `오늘` a narrow phone has 141px for it: the words are set smaller there, and cut before they are a second line */
          <span
            className={cx(
              "flex items-center gap-0.5",
              date !== today &&
                "@max-[420px]/bar:text-body @max-[372px]/bar:text-label @max-[372px]/bar:tracking-tight",
            )}
          >
            <span className="min-w-0 truncate">{formatPassedTitle(date)}</span>
            <IconArrowUp size={16} className="shrink-0 text-muted-foreground" />
          </span>
        ) : (
          formatWeekTitle(date)
        )
      }
      compact
      scrolled={scrolled}
      /* the pressed name has 4px at its left for its face: its words stay where the week's name began */
      className={cx("@container/bar", passed && "[&_h1]:-ml-1 [&_h1_button]:max-w-full")}
      {...(passed ? { onTitle: onTop, titleOpens: false, titleLabel: passedTitleLabel(date) } : {})}
      /* large letters: the week's name has the line and the steps the one under it */
      {...(large ? { below: steps } : { actions: steps })}
    />
  );
}
