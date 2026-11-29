import { useMemo } from "react";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";
import { stickersByDay, type DaySticker } from "./derive.ts";
import { useRoutineData, type ReadStatus } from "./use-routine-data.ts";

/**
 * The routine stickers of a month by day, for the calendar's cells: a quick lookup of what is stuck on each day, in the
 * order of the routines, with the routine's color and whether it is a planned sticker or an acorn. The waiting writes
 * are in it. A day with no sticker is not a key.
 */
export const useMonthRoutineStickers = (
  month: YearMonth,
  options: { readonly enabled?: boolean } = {},
): {
  readonly byDay: ReadonlyMap<LocalDate, ReadonlyArray<DaySticker>>;
  readonly status: ReadStatus;
  readonly refetch: () => void;
} => {
  const { data, status, refetch } = useRoutineData(month, options);
  const byDay = useMemo(() => stickersByDay(data, month), [data, month]);
  return { byDay, status, refetch };
};
