import { m } from "~/shared/i18n/index.ts";
import { partsOf, type LocalDate } from "~/shared/lib/dates.ts";

const dayNumber = (date: LocalDate): number => {
  const { year, month, day } = partsOf(date);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
};

/** What the chosen day is to the event the held to-do hangs on: `생일 9일 전`, `생일 당일`, `생일 2일 뒤`; nothing is blocked by it. */
export const relationOf = (event: { title: string; day: LocalDate }, chosen: LocalDate): string => {
  const days = dayNumber(event.day) - dayNumber(chosen);
  if (days > 0) return m.plan_place_before({ title: event.title, count: days });
  if (days < 0) return m.plan_place_after({ title: event.title, count: -days });
  return m.plan_place_same({ title: event.title });
};
