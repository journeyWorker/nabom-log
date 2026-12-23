/**
 * What the device holds of a person's records when a screen is drawn, as the reads the screens send answer them: the
 * keys are the ones the screens' own hooks use (`queryKeyOf` of their operation and input), so a screen drawn from them
 * is drawn from what it would read. What a test leaves out is an empty list.
 */
import { DEFAULT_EMOTIONS, SOMEDAY_LIST, UPCOMING_LIST } from "@nabom/domain";
import { orderQueryKey } from "~/entities/plan-item/model/list-order.ts";
import { stretchInput } from "~/entities/plan-item/model/queries.ts";
import { EMOTIONS_INPUT, monthInput } from "~/entities/day-record/model/queries.ts";
import { monthInput as insightInput } from "~/entities/insight/model/queries.ts";
import { RESTS_INPUT, ROUTINES_INPUT, stickersInput } from "~/entities/routine/model/queries.ts";
import { numbersRangeOf } from "~/pages/album/model/month-summary.ts";
import { HOLIDAYS_INPUT } from "~/entities/holiday/index.ts";
import { PREPARING_INPUT, upcomingInput } from "~/pages/someday/model/use-events.ts";
import {
  holidaysList,
  daysList,
  emotionsList,
  insightsList,
  photosList,
  planItemsList,
  planSeriesExpand,
  queryKeyOf,
  restPeriodsList,
  routinesList,
  stickersList,
} from "~/shared/api/index.ts";
import {
  addDays,
  firstDayOf,
  lastDayOf,
  monthOf,
  todayOf,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import type { Held } from "./screen.ts";

export interface MonthWorld {
  readonly items?: ReadonlyArray<unknown>;
  readonly occurrences?: ReadonlyArray<unknown>;
  readonly routines?: ReadonlyArray<unknown>;
  readonly rests?: ReadonlyArray<unknown>;
  readonly stickers?: ReadonlyArray<unknown>;
  readonly days?: ReadonlyArray<unknown>;
  readonly photos?: ReadonlyArray<unknown>;
  readonly insight?: unknown;
  /** The four one-row reads that decide whether this is the account's very first month: none has a row, or the account has records. */
  readonly firstMonth?: "empty" | "has";
  /** These reads end as failed. */
  readonly failing?: ReadonlyArray<"items" | "occurrences" | "insight" | "photos">;
}

export const VIEWER = { id: "usr_a", name: "사용자 A", operator: false };

/**
 * The reads of the 할 일 tab's 다가오는 날 group answered with nothing coming (the plans of the next 30 days, the series'
 * days of them, the events past them, what is prepared for them, the red days): the list draws a group under it only
 * once it is read, as a person sees the tab once its reads have come.
 */
export const nothingComing = (): ReadonlyArray<Held> => {
  const today = todayOf();
  const last = addDays(today, 30);
  return [
    { key: queryKeyOf(planItemsList, stretchInput(today, last)), data: { items: [] } },
    { key: queryKeyOf(planSeriesExpand, {}).concat([today, last]), data: { items: [] } },
    { key: queryKeyOf(planItemsList, upcomingInput(today)), data: { items: [] } },
    { key: queryKeyOf(planItemsList, PREPARING_INPUT), data: { items: [] } },
    { key: queryKeyOf(holidaysList, HOLIDAYS_INPUT), data: { items: [] } },
    ...unordered(UPCOMING_LIST, SOMEDAY_LIST),
  ];
};

/** Lists no order was given (D100): they stand as written. */
export const unordered = (...lists: ReadonlyArray<string>): ReadonlyArray<Held> =>
  lists.map((list) => ({ key: orderQueryKey(list), data: null }));

const page = (items: ReadonlyArray<unknown> | undefined) => ({ items: items ?? [] });

const down = new Error("the read did not go through");

/** The reads of the calendar for one month: what the grid, the line under it and the month's page read. */
export const monthWorld = (month: YearMonth, world: MonthWorld = {}): ReadonlyArray<Held> => {
  const failing = new Set(world.failing ?? []);
  const range = numbersRangeOf(month);
  const stretches = [
    { from: firstDayOf(month), to: lastDayOf(month) },
    { from: range.from, to: range.to },
  ];
  const today = todayOf();
  const reads: Array<Held> = [{ key: ["whoami"], data: VIEWER }];
  const ONE = { limit: 1 };
  if (world.firstMonth !== undefined) {
    const rows = world.firstMonth === "empty" ? [] : [{ id: "x" }];
    for (const operation of [planItemsList, routinesList, daysList, photosList])
      reads.push({ key: queryKeyOf(operation, ONE), data: page(rows) });
  }
  for (const { from, to } of stretches) {
    reads.push(
      failing.has("items")
        ? { key: queryKeyOf(planItemsList, stretchInput(from, to)), failed: down }
        : { key: queryKeyOf(planItemsList, stretchInput(from, to)), data: page(world.items) },
      failing.has("occurrences")
        ? { key: queryKeyOf(planSeriesExpand, {}).concat([from, to]), failed: down }
        : {
            key: queryKeyOf(planSeriesExpand, {}).concat([from, to]),
            data: page(world.occurrences),
          },
    );
  }
  reads.push(
    { key: queryKeyOf(routinesList, ROUTINES_INPUT), data: page(world.routines) },
    { key: queryKeyOf(restPeriodsList, RESTS_INPUT), data: page(world.rests) },
    { key: queryKeyOf(stickersList, stickersInput(month)), data: page(world.stickers) },
    { key: queryKeyOf(daysList, monthInput(month)), data: page(world.days) },
    failing.has("photos")
      ? { key: queryKeyOf(photosList, monthInput(month)), failed: down }
      : { key: queryKeyOf(photosList, monthInput(month)), data: page(world.photos) },
    { key: queryKeyOf(emotionsList, EMOTIONS_INPUT), data: page(DEFAULT_EMOTIONS) },
  );
  if (monthOf(today) !== month)
    reads.push({
      key: queryKeyOf(stickersList, stickersInput(monthOf(today))),
      data: page([]),
    });
  for (const include of [
    ["moods", "photos", "moments"],
    ["moods", "photos"],
  ] as const) {
    const key = queryKeyOf(insightsList, insightInput(month, today, include));
    reads.push(
      failing.has("insight")
        ? { key, failed: down }
        : { key, data: page(world.insight === undefined ? [] : [world.insight]) },
    );
  }
  return reads;
};
