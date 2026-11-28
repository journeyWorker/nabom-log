import type { EmotionState } from "@nabom/domain";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { failedIndexes, monthReadFailed } from "../model/read-failed.ts";
import { useHolidays } from "../model/use-holidays.ts";
import { useEmotions, useMonthDays } from "~/entities/day-record/index.ts";
import { useMonthRoutineStickers, type DaySticker } from "~/entities/routine/index.ts";
import {
  datedEntries,
  entriesByDay,
  usePlanSnapshot,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import {
  firstDayOf,
  lastDayOf,
  monthOf,
  todayOf,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { ErrorState, Pressable, useStaleMark } from "~/shared/ui/index.ts";
import { StartPlace, useOnline } from "~/widgets/app-shell/index.ts";
import { bandsOf, lanesOf, type Band } from "../model/bands.ts";
import { useFirstMonth } from "../model/use-first-month.ts";
import { useReturnedStickers } from "../model/use-returned-stickers.ts";
import { MonthGrid } from "./month-grid.tsx";
import { MonthBanner } from "./month-banner.tsx";

const NO_STICKERS: ReadonlyMap<LocalDate, ReadonlyArray<DaySticker>> = new Map();
const NO_ENTRIES: ReadonlyArray<Entry> = [];
const NO_BY_DAY: ReadonlyMap<LocalDate, ReadonlyArray<Entry>> = new Map();
const NO_MOODS: ReadonlyMap<LocalDate, EmotionState> = new Map();
const NO_DAYS: ReadonlySet<LocalDate> = new Set();
const NO_BANDS: ReadonlyArray<Band> = [];

/** The same line as the day's `일정 추가`: the green plus on the paper. */
function AddTodayRow({ onClick }: { readonly onClick: () => void }) {
  return (
    <Pressable
      {...openerProps("add-today")}
      onClick={onClick}
      className="group mx-page flex h-row items-center gap-3 self-start rounded-full pr-4 text-body text-primary-text"
    >
      <span className="flex size-target items-center justify-center">
        <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-75 ease-out group-active:scale-92 group-hover:brightness-95 motion-reduce:transition-none">
          <IconPlus size={20} />
        </span>
      </span>
      {m.calendar_add_today()}
    </Pressable>
  );
}

/** The way into the restore of a file, the small one under the start: the first month only. */
function ImportRecordsLink() {
  return (
    <Link
      to="/settings/import"
      className="mx-page flex min-h-target items-center gap-1 rounded-chip text-label text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {m.calendar_import_records()}
    </Link>
  );
}

/**
 * One month of the calendar: its frame of days, and under it the month in one line. A month with nothing yet, when it
 * is this month, has the start instead: `오늘 일정 추가`, and for an account that has nothing at all, under it the
 * smaller `기록 가져오기` (the restore of a file). Neither has a sentence. The frame stays while the month is read; when it cannot be
 * read the error takes the frame's place, so it and its retry are in the first screen. `openDay` is the day whose
 * page is open over the calendar.
 */
export function MonthView({
  month,
  openDay,
  onSelectDay,
  onAddToday,
}: {
  readonly month: YearMonth;
  readonly openDay: LocalDate | undefined;
  readonly onSelectDay: (date: LocalDate) => void;
  readonly onAddToday: () => void;
}) {
  const online = useOnline();
  const { snapshot, status, stale, refetch } = usePlanSnapshot(firstDayOf(month), lastDayOf(month));
  useStaleMark(stale || (status === "success" && !online));
  const entries = useMemo(() => datedEntries(snapshot), [snapshot]);
  const byDay = useMemo(() => entriesByDay(entries), [entries]);
  const bands = useMemo(() => bandsOf(entries), [entries]);
  const done = useMemo(
    () => new Set(entries.filter((entry) => entry.state === "done").map((entry) => entry.key)),
    [entries],
  );
  const routine = useMonthRoutineStickers(month);
  const record = useMonthDays(month);
  const holidays = useHolidays(month);
  const emotions = useEmotions();
  /* the cells draw these only once the month is read: while it is read a cell holds its number */
  const moodByDay = useMemo(() => {
    const result = new Map<LocalDate, EmotionState>();
    for (const [day, summary] of record.days) {
      const emotion = summary.mood === undefined ? undefined : emotions.byId.get(summary.mood);
      if (emotion !== undefined) result.set(day, emotion);
    }
    return result;
  }, [record.days, emotions.byId]);
  const emptyNow = status === "success" && entries.length === 0 && month === monthOf(todayOf());
  /* a month whose plans, routine stickers or day records could not be read says so, with a way to read again */
  const failed = monthReadFailed(status, routine.status, record.status);
  const retry = (): void => {
    const again = [refetch, routine.refetch, record.refetch];
    for (const index of failedIndexes(status, routine.status, record.status)) again[index]?.();
  };
  const firstMonth = useFirstMonth(emptyNow);
  /* a cell is drawn once, with everything it holds: its plans, its routine dots, its holidays and its records come together, so no dot arrives after the cell (offline there is nothing to wait for) */
  const drawn =
    status === "success" && (!online || (routine.status !== "pending" && !holidays.pending));
  const { held, delays } = useReturnedStickers(
    done,
    status === "success",
    openDay !== undefined,
    month,
  );

  return (
    <div className="flex flex-1 flex-col gap-2">
      {failed ? (
        <ErrorState
          title={m.calendar_load_title()}
          detail={m.calendar_load_detail()}
          onRetry={retry}
        />
      ) : (
        <MonthGrid
          month={month}
          entries={drawn ? entries : NO_ENTRIES}
          byDay={drawn ? byDay : NO_BY_DAY}
          held={held}
          delays={delays}
          stickersByDay={drawn ? routine.byDay : NO_STICKERS}
          moodByDay={drawn ? moodByDay : NO_MOODS}
          photoDays={drawn ? record.photoDays : NO_DAYS}
          holidayByDay={holidays.byDay}
          bands={drawn ? bands : NO_BANDS}
          lanes={drawn ? lanesOf(bands) : 0}
          loading={!drawn}
          onSelectDay={onSelectDay}
        />
      )}
      {status === "pending" && (
        <>
          <p aria-hidden className="tabular px-page text-label">
            <span className="text-title">&nbsp;</span>
          </p>
          {month === monthOf(todayOf()) && <StartPlace />}
        </>
      )}
      {status === "success" && !failed && (
        <MonthBanner
          month={month}
          holding={emptyNow ? <StartPlace /> : undefined}
          quiet={
            emptyNow ? (
              <div className="flex flex-col items-start gap-1">
                <AddTodayRow onClick={onAddToday} />
                {firstMonth === "yes" && <ImportRecordsLink />}
                {firstMonth === "unknown" && <div aria-hidden className="min-h-target" />}
              </div>
            ) : null
          }
        />
      )}
    </div>
  );
}
