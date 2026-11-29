import { useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { minutesNow } from "~/shared/lib/day/index.ts";

/** From six in the evening, by the clock of the device. */
export const EVENING_FROM = 18 * 60;

/** How many of the days that were asked about are kept: a day that is long gone is never opened as today again. */
const KEPT = 7;

interface Skipped {
  readonly days: ReadonlyArray<LocalDate>;
  readonly skip: (day: LocalDate) => void;
}

/** The days whose evening question was closed with `×`, on this device. */
const useSkipped = create<Skipped>()(
  persist(
    (set) => ({
      days: [],
      skip: (day) =>
        set((state) =>
          state.days.includes(day) ? state : { days: [...state.days, day].slice(-KEPT) },
        ),
    }),
    { name: "nabom.evening-ask.v1", version: 1 },
  ),
);

/**
 * `off`: no line. `inline`: the line stands under the date line in a place it has from the day's first frame (the
 * emotion was already read when the day was opened, so nothing is held or pushed for it). `float`: the emotion was read
 * after the day was opened, so the line comes over the foot of the day, in no place of the page's own: it pushes
 * nothing when it comes and nothing when it goes.
 */
export type EveningState = "off" | "inline" | "float";

/**
 * The one evening question of a day (`오늘 하루 어땠어요?`). It is asked on today, from six in the evening, when it was
 * not closed with `×` today and the day's emotion is read and not there. How it is drawn is decided when the day is
 * opened and never changes after: a day whose emotion was read by then gets the inline line (a place of the page's own
 * from the first frame), a day whose emotion is still being read gets the floating one when the read says so. A read that
 * fails asks nothing. The question goes when the emotion is left (the person came back from the look back) and `skip`
 * closes it for the day.
 */
export function useEveningAsk(
  date: LocalDate,
  mood: {
    readonly status: "pending" | "error" | "success";
    readonly written: boolean;
  },
): { readonly state: EveningState; readonly skip: () => void } {
  const skipped = useSkipped((state) => state.days.includes(date));
  const decide = (): EveningState => {
    if (date !== todayOf() || minutesNow() < EVENING_FROM) return "off";
    if (useSkipped.getState().days.includes(date)) return "off";
    return mood.status === "success" && !mood.written ? "inline" : "float";
  };
  const [opened, setOpened] = useState(() => ({ date, way: decide() }));
  if (opened.date !== date) setOpened({ date, way: decide() });
  const asks = opened.date === date && !skipped && mood.status === "success" && !mood.written;
  return { state: asks ? opened.way : "off", skip: () => useSkipped.getState().skip(date) };
}
