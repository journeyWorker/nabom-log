import { useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { minutesNow } from "./use-now.ts";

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
 * `ask`: the line is there and says its question. `held`: it will be asked once the day's emotion is read, and its place is
 * kept until then (so what is read moves nothing). `off`: there is no line.
 */
export type EveningState = "off" | "held" | "ask";

/**
 * The one evening question of a day (`오늘 하루 어땠어요?`): whether it is asked is decided once, when the day is
 * opened, and a page that is being looked at is never given a line it did not have. It is asked on today, from six in the
 * evening, when it was not closed with `×` today and the day's emotion is not there. While the emotion is being read the
 * line holds its place; it is `off` when that cannot be read, goes once the emotion is left (the person came back from
 * the look back), and `skip` closes it for the day.
 */
export function useEveningAsk(
  date: LocalDate,
  mood: {
    readonly status: "pending" | "error" | "success";
    readonly online: boolean;
    readonly written: boolean;
  },
): { readonly state: EveningState; readonly skip: () => void } {
  const skipped = useSkipped((state) => state.days.includes(date));
  const decide = (): boolean =>
    date === todayOf() &&
    minutesNow() >= EVENING_FROM &&
    !useSkipped.getState().days.includes(date);
  const [opened, setOpened] = useState(() => ({ date, asked: decide() }));
  if (opened.date !== date) setOpened({ date, asked: decide() });
  const asked = opened.date === date && opened.asked && !skipped;
  const state: EveningState = !asked
    ? "off"
    : mood.status === "success"
      ? mood.written
        ? "off"
        : "ask"
      : mood.status === "pending" && mood.online
        ? "held"
        : "off";
  return { state, skip: () => useSkipped.getState().skip(date) };
}
