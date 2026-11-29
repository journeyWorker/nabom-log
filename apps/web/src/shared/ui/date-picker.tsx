import { useMemo, type ComponentProps } from "react";
import { m } from "../i18n/index.ts";
import {
  firstDayOf,
  formatFullDate,
  formatMonthTitle,
  makeDate,
  monthOf,
  partsOf,
  todayOf,
  weekdayShortLabel,
  type LocalDate,
  type YearMonth,
} from "../lib/dates.ts";
import { IconSnow, IconUmbrella } from "./art/index.ts";
import { Calendar, CalendarDayButton } from "./calendar.tsx";

/** What the weather says of a day that has rain or snow: a mark under its number, and words for a reader. */
export type DayMark = "rain" | "snow" | "both";

const MARK_WORDS: Record<DayMark, () => string> = {
  rain: m.weather_news_rain,
  snow: m.weather_news_snow,
  both: m.weather_news_both,
};

/** A `LocalDate` as the picker's day: midnight of that day on the device's own clock, which is all the picker reads. */
const dayOf = (date: LocalDate): Date => {
  const { year, month, day } = partsOf(date);
  return new Date(year, month - 1, day);
};

const dateOf = (day: Date): LocalDate =>
  makeDate(day.getFullYear(), day.getMonth() + 1, day.getDate());

/**
 * A small month to choose one day from. Days before `min` are not chosen (the hint under the month says so). Choosing
 * is the act: `onSelect` runs on the tap, there is no second confirm. The month is shadcn's `Calendar`
 * (react-day-picker); the `LocalDate` strings are turned into its days here and back, nowhere else. Its words (the
 * month, the weekdays, what a reader says of a day) are the app's own, and today is the profile's today, not the
 * device's.
 */
export function DatePicker({
  onSelect,
  min = todayOf(),
  initialMonth,
  hint,
  selected,
  marks,
}: {
  readonly onSelect: (date: LocalDate) => void;
  /** The day that is chosen now, drawn as chosen (a picker whose choice is not the end of it). */
  readonly selected?: LocalDate;
  readonly min?: LocalDate;
  readonly initialMonth?: YearMonth;
  /** One line under the month, for a rule the picker enforces. */
  readonly hint?: string;
  /** Days with rain or snow, marked under their numbers (the place of a plan is chosen with the weather in sight). */
  readonly marks?: ReadonlyMap<LocalDate, DayMark>;
}) {
  /* the day button is one component for as long as the marks are the same, so the month is not drawn anew */
  const components = useMemo(
    () => ({
      DayButton: (props: ComponentProps<typeof CalendarDayButton>) => {
        const mark = marks?.get(dateOf(props.day.date));
        return (
          <CalendarDayButton {...props}>
            {props.children}
            {mark !== undefined && (
              <span
                aria-hidden
                className="absolute bottom-1 left-1/2 -translate-x-1/2 text-muted-foreground"
              >
                {mark === "snow" ? <IconSnow size={12} /> : <IconUmbrella size={12} />}
              </span>
            )}
          </CalendarDayButton>
        );
      },
    }),
    [marks],
  );
  return (
    <div className="flex flex-col gap-2">
      <Calendar
        mode="single"
        {...(selected === undefined ? {} : { selected: dayOf(selected) })}
        onSelect={(day) => {
          if (day !== undefined) onSelect(dateOf(day));
        }}
        disabled={{ before: dayOf(min) }}
        startMonth={dayOf(min)}
        defaultMonth={dayOf(firstDayOf(initialMonth ?? monthOf(min)))}
        today={dayOf(todayOf())}
        weekStartsOn={0}
        {...(marks === undefined ? {} : { components })}
        showOutsideDays={false}
        formatters={{
          formatCaption: (month) => formatMonthTitle(monthOf(dateOf(month))),
          formatWeekdayName: (weekday) => weekdayShortLabel(weekday.getDay()),
        }}
        labels={{
          labelPrevious: () => m.common_prev_month(),
          labelNext: () => m.common_next_month(),
          labelNav: () => m.common_month_nav(),
          labelGrid: (month) => formatMonthTitle(monthOf(dateOf(month))),
          labelDayButton: (day) => {
            const mark = marks?.get(dateOf(day));
            const name = formatFullDate(dateOf(day));
            return mark === undefined ? name : `${name}, ${MARK_WORDS[mark]()}`;
          },
        }}
        // the cells are the 44px target, a row 8px under the one above
        className="self-center bg-transparent p-0 [--cell-size:--spacing(11)]"
        classNames={{
          // the month is a heading in body size
          caption_label: "text-body font-bold select-none",
          // shadcn tints today and dims a day that is off to 50%; here today is the green face (as on the calendar and the week strip) and a
          // day that is off is the secondary colour alone
          today:
            "[&_button:not([data-selected-single=true])]:bg-primary [&_button]:font-bold [&_button:not([data-selected-single=true])]:text-primary-foreground",
          disabled: "text-muted-foreground",
          day_button: "tabular text-body disabled:opacity-100",
        }}
      />
      {hint !== undefined && (
        <p className="text-center text-caption text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
