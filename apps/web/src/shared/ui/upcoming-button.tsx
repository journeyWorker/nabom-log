import type { ComponentProps, ReactNode } from "react";
import { m } from "../i18n/index.ts";
import { cx } from "../lib/classes/index.ts";
import { isOtherYear, type YearMonth } from "../lib/dates.ts";
import { Button } from "./waiting-button.tsx";

/**
 * The way to what is coming, at the head of the calendar: its words and the place of the count. The calendar's first
 * frame draws it unseen, so the head is as tall from the start whatever the size of the text.
 */
export function UpcomingButton({
  month,
  count,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "children"> & {
  /** The month at the head. */
  readonly month: YearMonth;
  /** How far the nearest day is, once that is read. */
  readonly count?: ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="touch"
      className={cx("relative gap-1 px-2", className)}
      {...props}
    >
      {/* the words fold into the count when the head is short and the month's name is long (`2027년 7월`). They give their room up at once and fade where they stood, as the name of the other year comes (D154): out of the row, their end is the row's gap (4px) before the count, which is 4px inside the button. The head's width says whether they fold, so it is a transition and not a `Fade` */}
      <span
        aria-hidden
        className={cx(
          "whitespace-nowrap transition-opacity",
          isOtherYear(month)
            ? "pointer-events-none duration-fast ease-in motion-reduce:duration-instant! @max-[480px]/bar:absolute @max-[480px]/bar:right-[calc(100%-0.25rem)] @max-[480px]/bar:opacity-0"
            : "duration-base ease-enter motion-reduce:duration-fast!",
        )}
      >
        {m.calendar_upcoming_title()}
      </span>
      {/* the count's place is held from the first frame (`D-30` at the most, `오늘` as wide): the count that is read later fills it and pushes nothing over (D40) */}
      <span
        aria-hidden
        className="tabular min-w-[4ch] text-left text-caption font-bold text-primary-text"
      >
        {count}
      </span>
    </Button>
  );
}
