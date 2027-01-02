import { m } from "../i18n/index.ts";
import { isOtherYear, partsOf, type YearMonth } from "../lib/dates.ts";
import { Fade } from "./motion/fade.tsx";

/**
 * The name of a month at the head of a month's screen (the calendar, the growth and the album tabs): the month as large
 * as the head's name always is (`12월`), and for a month of another year the year before it in small quiet letters on
 * the same line (`2027년 1월`), so going from this year's months to another's changes no size and the name still fits
 * the tightest head (360px) beside its controls (C-13 of the design review of 2026.12.02-7). A reader is given the whole
 * `2027년 1월` (`formatMonthTitle`, the head's `titleLabel`).
 */
export function MonthTitle({
  month,
  fades = false,
}: {
  readonly month: YearMonth;
  /** The head stands while its months go by (the calendar's): a name of another year crosses with the one before it (D154). Left out where the whole screen fades with the month. */
  readonly fades?: boolean;
}) {
  const { year, month: number } = partsOf(`${month}-01`);
  const name = (
    <>
      {isOtherYear(month) && (
        <>
          <span className="text-label text-muted-foreground">{m.common_year({ year })}</span>{" "}
        </>
      )}
      {m.common_month_short({ month: number })}
    </>
  );
  return (
    <span className="whitespace-nowrap">
      {fades ? (
        <Fade inline face={String(year)}>
          {name}
        </Fade>
      ) : (
        name
      )}
    </span>
  );
}
