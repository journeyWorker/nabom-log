import { monthlyRrule } from "@nabom/domain";
import { AccountSpec, contractOperations, InsightSpec, parseQuery } from "@nabom/contract";
import { Result } from "effect";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { handlers } from "../mocks/handlers.ts";
import { getState, resetState } from "../mocks/store.ts";
import { monthInput, momentsInput } from "~/entities/insight/model/queries.ts";
import { stretchInput } from "~/entities/plan-item/model/queries.ts";
import type { Snapshot } from "~/entities/plan-item/index.ts";
import { monthNumbersOf, numbersRangeOf } from "~/pages/calendar/model/month-summary.ts";
import { insightsList } from "~/shared/api/operations-insight.ts";
import {
  addDays,
  firstDayOf,
  lastDayOf,
  monthOf,
  partsOf,
  shiftMonth,
  todayOf,
} from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

const server = setupServer(...handlers);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});

const today = todayOf();
const tomorrow = addDays(today, 1);
const month = monthOf(today);
const base = "http://localhost";
const date = (on: string) => ({ kind: "date", on });

interface Answer {
  readonly status: number;
  readonly body: {
    readonly ok: boolean;
    readonly data: {
      readonly items: ReadonlyArray<Record<string, unknown>>;
      readonly nextCursor?: string;
    };
    readonly error: { readonly code: string };
  };
}

const send = async (method: string, path: string, body?: object): Promise<Answer> => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(method === "POST" ? { "Idempotency-Key": uuidv7() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

/** `limit` and `cursor` are URL parameters, never body members. */
const insights = (
  input: { readonly where?: object; readonly sort?: unknown; readonly include?: unknown },
  paging = "",
) =>
  send("QUERY", `/v1/insights${paging}`, {
    where: input.where,
    sort: input.sort,
    include: input.include,
  });

beforeEach(() => {
  resetState(today, true);
});

describe("the web asks the contract's way", () => {
  test("`insights.list` is the contract's route and its queries parse", () => {
    const route = contractOperations([AccountSpec, InsightSpec])
      .find((operation) => operation.name === insightsList.name)
      ?.routes.find((each) => each.method === insightsList.method);
    expect(route?.path).toBe(insightsList.path({}));
    const registry = InsightSpec.collections.insights.query;
    expect(
      Result.isSuccess(parseQuery(registry, monthInput(month, today, ["routines", "moods"]))),
    ).toBe(true);
    expect(Result.isSuccess(parseQuery(registry, momentsInput(today)))).toBe(true);
  });
});

describe("the numbers of a month", () => {
  test("without the day they are as of, the read is refused", async () => {
    const answer = await insights({ where: { month } });
    expect(answer.status).toBe(422);
    expect(answer.body.error.code).toBe("QUERY_INVALID");
  });

  /** One of each: open, done, done early, postponed and then done early, a repeat done, a "more" sticker. */
  const makeMonth = async () => {
    const plan = async (on: string) => {
      const id = newId("itm");
      await send("POST", "/v1/plan-items", {
        id,
        title: "a",
        category: "todo",
        placement: date(on),
      });
      return id;
    };
    await plan(today);
    await send("POST", `/v1/plan-items/${await plan(today)}/complete`, { today });
    await send("POST", `/v1/plan-items/${await plan(tomorrow)}/complete`, { today });
    const moved = await plan(today);
    const end = newId("itm");
    await send("POST", `/v1/plan-items/${moved}/move`, { newId: end, to: date(tomorrow), today });
    await send("POST", `/v1/plan-items/${end}/complete`, { today });
    const series = newId("ser");
    await send("POST", "/v1/plan-series", {
      id: series,
      title: "r",
      category: "fixed",
      rrule: monthlyRrule(partsOf(today).day),
      start: today,
    });
    await send("POST", `/v1/plan-series/${series}/occurrences/${today}/complete`, { today });
    getState(today).routine.stickers.push({
      id: newId("stk"),
      routineId: newId("rtn"),
      on: today,
      kind: "more",
    } as never);
  };

  test("the device counts what the server counts from the same records", async () => {
    await makeMonth();
    const server = (await insights(monthInput(month, today, []))).body.data.items[0];
    const { where, sort } = stretchInput(firstDayOf(month), lastDayOf(month));
    const items = await send("QUERY", "/v1/plan-items?limit=200", { where, sort });
    const occurrences = await send("QUERY", "/v1/plan-series/expand", {
      from: firstDayOf(month),
      to: lastDayOf(month),
    });
    const snapshot = {
      items: items.body.data.items,
      occurrences: occurrences.body.data.items,
      series: [],
    } as unknown as Snapshot;
    const device = monthNumbersOf(snapshot, getState(today).routine.stickers, month, today);
    expect(device).toEqual({
      planned: server?.["planned"],
      done: server?.["done"],
      open: server?.["open"],
      recovered: server?.["recovered"],
      bonus: server?.["bonus"],
    });
    // open and done today and the repeat; the postponed one and the early ones are in no denominator
    expect(device).toEqual({ planned: 3, done: 2, open: 1, recovered: 1, bonus: 3 });
  });

  test("a repeat's occurrence of next month done early today is a bonus of this month on the device too", async () => {
    const series = newId("ser");
    const later = addDays(lastDayOf(month), 1);
    await send("POST", "/v1/plan-series", {
      id: series,
      title: "r",
      category: "fixed",
      rrule: monthlyRrule(partsOf(later).day),
      start: firstDayOf(month),
    });
    await send("POST", `/v1/plan-series/${series}/occurrences/${later}/complete`, { today });
    const server = (await insights(monthInput(month, today, []))).body.data.items[0];
    const { from, to } = numbersRangeOf(month);
    const { where, sort } = stretchInput(from, to);
    const items = await send("QUERY", "/v1/plan-items?limit=200", { where, sort });
    const occurrences = await send("QUERY", "/v1/plan-series/expand", { from, to });
    const snapshot = {
      items: items.body.data.items,
      occurrences: occurrences.body.data.items,
      series: [],
    } as unknown as Snapshot;
    const device = monthNumbersOf(snapshot, getState(today).routine.stickers, month, today);
    expect(server?.["bonus"]).toBe(1);
    expect(device.bonus).toBe(server?.["bonus"]);
  });

  test("a record made late changes the month it belongs to, and no other month shows it", async () => {
    await makeMonth();
    const before = shiftMonth(month, -1);
    const answer = await insights({ where: { month: { $in: [before, month] }, asOf: today } });
    const [earlier, later] = answer.body.data.items;
    expect(earlier?.["planned"]).toBe(0);
    expect(later?.["planned"]).toBe(3);
  });
});

describe("the moments", () => {
  const photo = (day: string, order: number) => ({ id: newId("pho"), day, order });

  test("the days with a photo or a diary, the latest first, a month at a time; blanks and moods are no card", async () => {
    const state = getState(today);
    const previous = addDays(firstDayOf(month), -3);
    const five = [0, 1, 2, 3, 4].map((order) => photo(today, order));
    state.record.photos.push(...five, photo(addDays(today, -1), 0), photo(addDays(today, -1), 1));
    state.record.days.push(
      { day: addDays(today, -1), diary: "첫째 줄\n\n둘째 줄\n셋째 줄", line: "한 줄" },
      { day: addDays(today, -2), diary: "  \n\t" },
      { day: addDays(today, -3), mood: state.record.emotions[0]?.id as string },
      { day: previous, diary: "지난 달" },
    );
    const first = await insights(momentsInput(today), "?limit=1");
    const page = first.body.data.items[0] as unknown as {
      month: string;
      moments: ReadonlyArray<{
        day: string;
        photos: ReadonlyArray<string>;
        morePhotos: number;
        diaryLines?: string[];
      }>;
    };
    expect(page.month).toBe(month);
    expect(page.moments.map((card) => card.day)).toEqual(
      [today, addDays(today, -1)].filter((day) => monthOf(day) === month),
    );
    const todays = page.moments.find((card) => card.day === today);
    expect(todays?.photos).toHaveLength(3);
    expect(todays?.morePhotos).toBe(2);
    expect(first.body.data.nextCursor).toBeDefined();
    const next = await insights(
      momentsInput(today),
      `?limit=1&cursor=${first.body.data.nextCursor}`,
    );
    expect(next.body.data.items[0]?.["month"]).toBe(monthOf(previous));
    expect(next.body.data.nextCursor).toBeUndefined();
  });

  test("a person with no photo and no diary has no month to read", async () => {
    const answer = await insights(momentsInput(today), "?limit=1");
    expect(answer.body.data.items).toEqual([]);
  });
});
