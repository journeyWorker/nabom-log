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
import { MonthTiles } from "~/shared/ui/index.ts";
import type { PickView } from "../model/selection.ts";
import { DayCell } from "./day-cell.tsx";

const NONE: ReadonlyArray<never> = [];

/**
 * A month of days, Sunday first, each with the places of its plans. The frame takes the height it is given and splits
 * it between the weeks. While the month is read the days hold only their numbers.
 */
export function MonthGrid({
  month,
  bonusByDay,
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
  tile,
  tileWidth,
  pick,
  onSelectDay,
}: {
  readonly month: YearMonth;
  /** The plans done that day that were planned for a later one (the acorns of the day), by day. */
  readonly bonusByDay: ReadonlyMap<LocalDate, ReadonlyArray<Entry>>;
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
  /** The height of a day's tile in px. */
  readonly tile: number;
  /** The width of a day's tile in px (0 while it is not measured): a narrow tile has its emotion's face under its number. */
  readonly tileWidth: number;
  /** What the calendar's mode makes of each day: chosen, between, not to be chosen, the one Tab stops on. */
  readonly pick: PickView;
  readonly onSelectDay: (date: LocalDate) => void;
}) {
  const today = todayOf();
  const { year, month: monthNumber } = partsOf(firstDayOf(month));
  const label = m.calendar_grid_label({ year, month: monthNumber });
  return (
    <div role="group" aria-label={label} aria-busy={loading}>
      <MonthTiles
        month={month}
        tile={tile}
        renderDay={(date, height) => {
          const standing = pick.standing(date);
          return (
            <DayCell
              date={date}
              isToday={date === today}
              selected={standing === "edge"}
              between={standing === "between"}
              disabled={pick.disabled(date)}
              interactive={pick.interactive}
              tabStop={pick.tabStop === date}
              drop={pick.drop}
              dropOver={pick.dropOver === date}
              overlay={pick.overlay?.(date, { stickers: stickersByDay.get(date) ?? NONE })}
              dayEntries={byDay.get(date) ?? NONE}
              bonus={bonusByDay.get(date) ?? NONE}
              held={held}
              delays={delays}
              stickers={stickersByDay.get(date) ?? NONE}
              mood={moodByDay.get(date)}
              hasPhoto={photoDays.has(date)}
              holiday={holidayByDay.get(date)}
              weather={weatherByDay.get(date)}
              height={height}
              width={tileWidth}
              loading={loading}
              bands={bands}
              lanes={lanes}
              onSelect={onSelectDay}
            />
          );
        }}
      />
    </div>
  );
}
