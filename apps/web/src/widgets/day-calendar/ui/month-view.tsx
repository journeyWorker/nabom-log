import type { EmotionState } from "@nabom/domain";
import { memo, useMemo } from "react";
import { failedIndexes, monthReadFailed } from "../model/read-failed.ts";
import { firstFailure } from "~/shared/api/index.ts";
import { useCellWeather } from "~/features/weather/index.ts";
import { useHolidays } from "~/entities/holiday/index.ts";
import { useEmotions, useMonthDays } from "~/entities/day-record/index.ts";
import { useMonthRoutineStickers, type DaySticker } from "~/entities/routine/index.ts";
import {
  bonusByDay,
  datedEntries,
  entriesByDay,
  usePlanSnapshot,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { firstDayOf, lastDayOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import { ReadError, useStaleMark } from "~/shared/ui/index.ts";
import { useOnline } from "~/shared/lib/window/index.ts";
import { bandsOf, lanesOf, type Band } from "../model/bands.ts";
import { cellEntries } from "../model/slots.ts";
import { useReturnedStickers } from "../model/use-returned-stickers.ts";
import { OPEN_PICK, type PickView } from "../model/selection.ts";
import { MonthGrid } from "./month-grid.tsx";

const NO_STICKERS: ReadonlyMap<LocalDate, ReadonlyArray<DaySticker>> = new Map();
const NO_BY_DAY: ReadonlyMap<LocalDate, ReadonlyArray<Entry>> = new Map();
const NO_MOODS: ReadonlyMap<LocalDate, EmotionState> = new Map();
const NO_DAYS: ReadonlySet<LocalDate> = new Set();
const NO_BANDS: ReadonlyArray<Band> = [];
const NO_HOLIDAYS: ReadonlyMap<LocalDate, string> = new Map();

/**
 * One month of the calendar: its weeks of days and nothing else (no line under it, no sentence for a month with
 * nothing in it). The frame stays while the month is read; when it cannot be read the error takes the frame's place, so
 * it and its retry are in the first screen. `openDay` is the day whose page is open over the calendar; `pick` says how the
 * calendar's mode draws each day (the chosen one, the days between, those that cannot be chosen).
 */
export const MonthView = memo(function MonthView({
  month,
  openDay,
  tile = 96,
  tileWidth = 0,
  pick = OPEN_PICK,
  reading = true,
  edgeToEdge = false,
  onSelectDay,
}: {
  readonly month: YearMonth;
  readonly openDay: LocalDate | undefined;
  readonly tile?: number;
  /** The width of a day's tile in px (0 while it is not measured). */
  readonly tileWidth?: number;
  readonly pick?: PickView;
  /** The month is in the window and the scroll has stopped: only then is it asked of the server (a month that went by in a fling is not). What it already holds is drawn either way. */
  readonly reading?: boolean;
  /** The month is as wide as the window under 600px (the calendar tab's own): what stands in place of its grid keeps the room every screen has at its sides. */
  readonly edgeToEdge?: boolean;
  readonly onSelectDay: (date: LocalDate) => void;
}) {
  const online = useOnline();
  const { snapshot, status, failure, refetch } = usePlanSnapshot(
    firstDayOf(month),
    lastDayOf(month),
    {
      enabled: reading,
    },
  );
  /* what is drawn was last seen when its read failed (said by why) or when there is no connection to read it with */
  useStaleMark(
    status === "success" ? firstFailure(failure, online ? undefined : "unreachable") : undefined,
  );
  /* the cells draw no to-do (D108): every mark of the month below is made of these */
  const entries = useMemo(() => cellEntries(datedEntries(snapshot)), [snapshot]);
  const byDay = useMemo(() => entriesByDay(entries), [entries]);
  const bands = useMemo(() => bandsOf(entries), [entries]);
  /* the bonus of every day is found once for the month, not by each cell looking through every plan of the month */
  const bonus = useMemo(() => bonusByDay(entries), [entries]);
  const lanes = useMemo(() => lanesOf(bands), [bands]);
  const done = useMemo(
    () => new Set(entries.filter((entry) => entry.state === "done").map((entry) => entry.key)),
    [entries],
  );
  const routine = useMonthRoutineStickers(month, { enabled: reading });
  const record = useMonthDays(month, { enabled: reading });
  const holidays = useHolidays(month, { enabled: reading });
  const emotions = useEmotions();
  const weatherByDay = useCellWeather();
  /* the cells draw these only once the month is read: while it is read a cell holds its number */
  const moodByDay = useMemo(() => {
    const result = new Map<LocalDate, EmotionState>();
    for (const [day, summary] of record.days) {
      const emotion = summary.mood === undefined ? undefined : emotions.byId.get(summary.mood);
      if (emotion !== undefined) result.set(day, emotion);
    }
    return result;
  }, [record.days, emotions.byId]);
  /* a month whose plans, routine stickers or day records could not be read says so, with a way to read again; with no
     connection a month the device has no plans of cannot be read either, so it says so from the moment it is drawn,
     not as a grid of empty tiles while its scroll stops and its read fails (nothing is waited for offline) */
  const unseen = !online && status === "pending";
  const failed = unseen || monthReadFailed(status, routine.status, record.status);
  const retry = (): void => {
    const again = [refetch, routine.refetch, record.refetch];
    if (unseen) refetch();
    for (const index of failedIndexes(status, routine.status, record.status)) again[index]?.();
  };
  /* a cell is drawn once, with everything it holds: its plans, its routine dots, its holidays and its records (the moods and the photos) come together, so nothing arrives after the cell (D40). A read that failed is not waited for, and offline there is nothing to wait for */
  const drawn =
    status === "success" &&
    (!online || (routine.status !== "pending" && !holidays.pending && record.status !== "pending"));
  const { held, delays } = useReturnedStickers(
    done,
    status === "success",
    openDay !== undefined,
    month,
  );

  return failed ? (
    <div className={edgeToEdge ? "px-margin two:px-0" : undefined}>
      <ReadError title={m.calendar_load_title()} onRetry={retry} />
    </div>
  ) : (
    <MonthGrid
      month={month}
      bonusByDay={drawn ? bonus : NO_BY_DAY}
      byDay={drawn ? byDay : NO_BY_DAY}
      held={held}
      delays={delays}
      stickersByDay={drawn ? routine.byDay : NO_STICKERS}
      moodByDay={drawn ? moodByDay : NO_MOODS}
      photoDays={drawn ? record.photoDays : NO_DAYS}
      holidayByDay={drawn ? holidays.byDay : NO_HOLIDAYS}
      weatherByDay={weatherByDay}
      bands={drawn ? bands : NO_BANDS}
      lanes={drawn ? lanes : 0}
      loading={!drawn}
      tile={tile}
      tileWidth={tileWidth}
      pick={pick}
      onSelectDay={onSelectDay}
    />
  );
});
