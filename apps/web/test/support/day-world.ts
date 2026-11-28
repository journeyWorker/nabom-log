/** What the day-timeline tests share: a day that is over, plans made with a title and a time, and the day as the tests read it. */
import type { PlanItemState } from "@nabom/domain";
import { describe, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { serverIs, within } from "./dom.tsx";

/** A day of last month that is over whatever day the test runs on, so no line of now stands on it and nothing is ahead. */
export const past = `${shiftMonth(monthOf(todayOf()), -1)}-15`;
export const today = todayOf();

/** The one test of a scenario, under a describe of the same id: evidence binds a scenario to the tests that start with its id. */
export const scenario = (id: string, title: string, run: () => Promise<void>): void => {
  describe(`${id}: ${title}`, () => {
    test(`${id}: ${title}`, run, 30_000);
  });
};

export const plan = (
  on: string,
  title: string,
  extra: Partial<PlanItemState> = {},
): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title,
    category: "appointment",
    placement: { kind: "date", on },
    outcome: "open",
    chainRoot: id,
    chainRootOn: on,
    ...extra,
  } as PlanItemState;
};

/** A day with nothing else on it: the plans of `put` and no routine. */
export const dayHolds = (on: string, put: ReadonlyArray<PlanItemState> = []) =>
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = put.map((item) => ({ ...item, placement: { kind: "date", on } })) as never;
    },
  });

export const dayAt = (date: string) => `/day/${date}`;
export const hourButton = (day: HTMLElement, name: string): HTMLElement =>
  within(day).getByRole("button", { name: m.day_slot({ hour: name }) });
export const slots = (day: HTMLElement): ReadonlyArray<HTMLElement> =>
  within(day).getAllByRole("button", { name: /비어 있음, 일정 넣기$/ });
export const blocks = (day: HTMLElement): ReadonlyArray<HTMLElement> => [
  ...day.querySelectorAll<HTMLElement>("[data-slot=time-block]"),
];
