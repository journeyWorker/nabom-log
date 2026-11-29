import type { EmotionState, RainKind } from "@nabom/domain";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { DaySticker } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  partsOf,
  todayOf,
  firstDayOf,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import type { Band } from "../model/bands.ts";
import { MonthFrame } from "~/widgets/app-shell/index.ts";
import { DayCell } from "./day-cell.tsx";

const NONE: ReadonlyArray<never> = [];

/**
 * A month of days, Sunday first, each with the places of its plans. The frame takes the height it is given and splits
 * it between the weeks. While the month is read the days hold only their numbers.
 */
export function MonthGrid({
  month,
  entries,
  byDay,
  held,
  delays,
  stickersByDay,
  moodByDay,
  photoDays,
  holidayByDay,
  weatherByDay,
  bands,
  lanes,
  loading,
  selected,
  onSelectDay,
}: {
  readonly month: YearMonth;
  readonly entries: ReadonlyArray<Entry>;
  readonly byDay: ReadonlyMap<LocalDate, ReadonlyArray<Entry>>;
  readonly held: ReadonlySet<string>;
  readonly delays: ReadonlyMap<string, number>;
  /** What the month holds besides its plans, read once by the view: routine stickers, the day's emotion, the days with a photo. */
  readonly stickersByDay: ReadonlyMap<LocalDate, ReadonlyArray<DaySticker>>;
  readonly moodByDay: ReadonlyMap<LocalDate, EmotionState>;
  readonly photoDays: ReadonlySet<LocalDate>;
  /** The public holidays of the month by day, with their names: their numbers are red. */
  readonly holidayByDay: ReadonlyMap<LocalDate, string>;
  /** The days the forecast gives rain or snow. */
  readonly weatherByDay: ReadonlyMap<LocalDate, RainKind>;
  /** The bands of the plans over several days, and the lanes of them a cell holds. */
  readonly bands: ReadonlyArray<Band>;
  readonly lanes: number;
  readonly loading: boolean;
  /** The day the column beside the calendar shows: its cell has an outline. */
  readonly selected?: LocalDate | undefined;
  readonly onSelectDay: (date: LocalDate) => void;
}) {
  const today = todayOf();
  const { year, month: monthNumber } = partsOf(firstDayOf(month));
  return (
    <MonthFrame
      month={month}
      label={m.calendar_grid_label({ year, month: monthNumber })}
      busy={loading}
      renderDay={(date, height) => (
        <DayCell
          date={date}
          isToday={date === today}
          selected={date === selected}
          dayEntries={byDay.get(date) ?? NONE}
          allEntries={entries}
          held={held}
          delays={delays}
          stickers={stickersByDay.get(date) ?? NONE}
          mood={moodByDay.get(date)}
          hasPhoto={photoDays.has(date)}
          holiday={holidayByDay.get(date)}
          weather={weatherByDay.get(date)}
          height={height}
          bands={bands}
          lanes={lanes}
          onSelect={onSelectDay}
        />
      )}
    />
  );
}
