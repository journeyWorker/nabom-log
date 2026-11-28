import { parseQuery, RoutineSpec } from "@nabom/contract";
import {
  routineAchievement,
  routineNumbers,
  type RestRow,
  type RoutineState,
  type RoutineWorld,
} from "@nabom/domain";
import { Result } from "effect";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { dayLines, moreOn, restGroups, stickersByDay } from "~/entities/routine/model/derive.ts";
import { applyPending } from "~/entities/routine/model/overlay.ts";
import { RESTS_INPUT, ROUTINES_INPUT, stickersInput } from "~/entities/routine/model/queries.ts";
import type { RoutineData } from "~/entities/routine/model/use-routine-data.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf, weekdayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import { handlers } from "../mocks/handlers.ts";
import { resetState } from "../mocks/store.ts";

const server = setupServer(...handlers);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});

const today = todayOf();
const tomorrow = addDays(today, 1);
const base = "http://localhost";

beforeEach(() => {
  resetState(today, true);
});

interface Answer {
  readonly status: number;
  readonly body: {
    readonly ok: boolean;
    readonly data: Record<string, unknown> & {
      readonly items: ReadonlyArray<Record<string, unknown>>;
    };
    readonly error: { readonly code: string; readonly field?: string };
  };
}

const send = async (method: string, path: string, body?: object): Promise<Answer> => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(method === "QUERY" || method === "GET" ? {} : { "Idempotency-Key": uuidv7() }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

const makeRoutine = async (days: ReadonlyArray<number>, name = "운동"): Promise<string> => {
  const id = newId("rtn");
  await send("POST", "/v1/routines", { id, name, color: "green", days, today });
  return id;
};
const stick = (routineId: string, on: string) =>
  send("POST", "/v1/stickers", { id: newId("stk"), routineId, on, today });

const thisWeekday = weekdayOf(today);
const otherWeekday = (thisWeekday + 3) % 7;

describe("the mock server keeps the routine rules", () => {
  test("a sticker on a planned day is planned, on any other day it is a bonus", async () => {
    const planned = await makeRoutine([thisWeekday]);
    const other = await makeRoutine([otherWeekday], "스트레칭");
    expect((await stick(planned, today)).body.data["kind"]).toBe("planned");
    expect((await stick(other, today)).body.data["kind"]).toBe("more");
  });

  test("one sticker a day, none for a day that has not come, and a second take-off is refused", async () => {
    const routine = await makeRoutine([thisWeekday]);
    const first = await stick(routine, today);
    expect((await stick(routine, today)).body.error.code).toBe("STICKER_CONFLICT");
    const ahead = await stick(routine, tomorrow);
    expect(ahead.body.error.code).toBe("INPUT_INVALID");
    expect(ahead.body.error.field).toBe("/on");
    const id = String(first.body.data["id"]);
    expect((await send("DELETE", `/v1/stickers/${id}`)).status).toBe(200);
    expect((await send("DELETE", `/v1/stickers/${id}`)).body.error.code).toBe("STICKER_NOT_FOUND");
  });

  test("archiving a routine with today's sticker begins tomorrow, and a rest cannot cover a stuck day", async () => {
    const routine = await makeRoutine([thisWeekday]);
    await stick(routine, today);
    const rest = await send("POST", "/v1/rest-periods", {
      id: newId("rst"),
      routines: [routine],
      from: today,
      to: tomorrow,
      today,
    });
    expect(rest.body.error.code).toBe("REST_PERIOD_CONFLICT");
    const archived = await send("POST", `/v1/routines/${routine}/archive`, { today });
    expect(archived.body.data["archivedFrom"]).toBe(tomorrow);
  });

  test("a rest with no last day and no day to look again is refused", async () => {
    const routine = await makeRoutine([thisWeekday]);
    const rest = await send("POST", "/v1/rest-periods", {
      id: newId("rst"),
      routines: [routine],
      from: today,
      today,
    });
    expect(rest.body.error.code).toBe("INPUT_INVALID");
  });
});

const MON_WED_FRI = [1, 3, 5];
/** A Monday, a Tuesday and a Wednesday in one week. */
const MONDAY = "2026-11-23";
const TUESDAY = "2026-11-24";
const WEDNESDAY = "2026-11-25";
const NOW = "2026-11-26";

const routine: RoutineState = {
  id: "rtn_a",
  name: "운동",
  color: "green",
  order: 1,
  createdOn: "2026-10-01",
  dayRules: [{ from: "2026-10-01", days: MON_WED_FRI }],
};
const restOnWednesday: RestRow = {
  restId: "rst_a",
  routineId: "rtn_a",
  from: WEDNESDAY,
  to: WEDNESDAY,
};

const row = (operation: string, input: object): OutboxRow => ({
  key: uuidv7(),
  owner: "usr_a",
  operation,
  input,
  createdAt: 0,
});

const dataOf = (world: RoutineWorld): RoutineData => ({
  routines: [...world.routines.values()],
  rests: [...world.rests.values()],
  stickers: [...world.stickers.values()],
  world,
});

describe("what a day page shows", () => {
  const data = dataOf(applyPending([routine], [restOnWednesday], [], []));

  test("a day with no occurrence has no line, and the routine is offered as 더 해냄", () => {
    expect(dayLines(data, MONDAY).map((line) => line.routine.id)).toEqual(["rtn_a"]);
    expect(dayLines(data, TUESDAY)).toEqual([]);
    expect(dayLines(data, WEDNESDAY)).toEqual([]);
    expect(moreOn(data, WEDNESDAY).map((each) => each.id)).toEqual(["rtn_a"]);
    expect(moreOn(data, MONDAY)).toEqual([]);
  });

  test("a sticker waiting on the device shows at once, as a planned one or an acorn by the day", () => {
    const waiting = dataOf(
      applyPending(
        [routine],
        [restOnWednesday],
        [],
        [
          row("stickers.create", { id: "stk_1", routineId: "rtn_a", on: MONDAY, today: NOW }),
          row("stickers.create", { id: "stk_2", routineId: "rtn_a", on: TUESDAY, today: NOW }),
        ],
      ),
    );
    expect(dayLines(waiting, MONDAY)[0]?.sticker?.kind).toBe("planned");
    expect(dayLines(waiting, TUESDAY)[0]?.sticker?.kind).toBe("more");
    expect(moreOn(waiting, TUESDAY)).toEqual([]);
    const month = stickersByDay(waiting, "2026-11");
    expect(month.get(MONDAY)?.[0]?.color).toBe("green");
    // the take-off waiting after it shows too, and a write the server already holds changes nothing twice
    const taken = applyPending(
      [routine],
      [],
      [],
      [
        row("stickers.create", { id: "stk_1", routineId: "rtn_a", on: MONDAY, today: NOW }),
        row("stickers.create", { id: "stk_1", routineId: "rtn_a", on: MONDAY, today: NOW }),
        row("stickers.delete", { id: "stk_1" }),
      ],
    );
    expect(taken.stickers.size).toBe(0);
  });

  test("archiving with today's sticker keeps today's line and drops tomorrow's", () => {
    const stuckDays = ["2026-11-27"];
    const archived = dataOf(
      applyPending(
        [{ ...routine, dayRules: [{ from: "2026-10-01", days: [0, 1, 2, 3, 4, 5, 6] }] }],
        [],
        [],
        [
          row("stickers.create", { id: "stk_3", routineId: "rtn_a", on: NOW, today: NOW }),
          row("routines.archive", { id: "rtn_a", today: NOW }),
        ],
      ),
    );
    expect(dayLines(archived, NOW)).toHaveLength(1);
    expect(dayLines(archived, stuckDays[0] ?? "")).toEqual([]);
  });

  test("the achievement of Monday, Wednesday and Friday with Wednesday resting and Mon and Fri stuck is 2 of 2", () => {
    const monday = { id: "stk_m", routineId: "rtn_a", on: MONDAY, kind: "planned" } as const;
    const friday = { id: "stk_f", routineId: "rtn_a", on: "2026-11-27", kind: "planned" } as const;
    const result = routineAchievement(
      [routine],
      [restOnWednesday],
      [monday, friday],
      { from: "2026-11-23", to: "2026-11-29" },
      "2026-11-29",
    );
    expect(result).toEqual({ occurrences: 2, stuck: 2 });
  });

  test("the growth row reads the days to do first and the days done after, and done is never more", () => {
    const stuck = [
      { id: "stk_1", routineId: "rtn_a", on: "2026-11-02", kind: "planned" },
      { id: "stk_2", routineId: "rtn_a", on: "2026-11-04", kind: "planned" },
    ] as const;
    const [numbers] = routineNumbers([routine], [], stuck, "2026-11", NOW);
    expect(numbers).toEqual({ routineId: "rtn_a", occurrences: 11, stuck: 2 });
    expect(numbers?.stuck).toBeLessThanOrEqual(numbers?.occurrences ?? 0);
    expect(
      m.growth_routine_row({
        name: routine.name,
        occurrences: numbers?.occurrences ?? 0,
        stuck: numbers?.stuck ?? 0,
      }),
    ).toBe("운동 11일 중 2일");
  });
});

describe("the rests that are not over", () => {
  test("one that has begun can be ended, one that has not is cancelled, and a day to look again that came says so", () => {
    const rests: RestRow[] = [
      { restId: "rst_going", routineId: "rtn_a", from: addDays(today, -3), reviewOn: today },
      { restId: "rst_coming", routineId: "rtn_a", from: addDays(today, 3), to: addDays(today, 4) },
      { restId: "rst_over", routineId: "rtn_a", from: addDays(today, -9), to: addDays(today, -7) },
    ];
    const groups = restGroups(dataOf(applyPending([routine], rests, [], [])), today);
    expect(groups.map((group) => [group.restId, group.phase, group.asking])).toEqual([
      ["rst_going", "going", true],
      ["rst_coming", "coming", false],
    ]);
  });
});

describe("the reads are in the contract's grammar", () => {
  test("each is a query the routine collections accept", () => {
    const { routines, stickers, "rest-periods": rests } = RoutineSpec.collections;
    expect(Result.isSuccess(parseQuery(routines.query, ROUTINES_INPUT))).toBe(true);
    expect(Result.isSuccess(parseQuery(rests.query, RESTS_INPUT))).toBe(true);
    expect(Result.isSuccess(parseQuery(stickers.query, stickersInput("2026-11")))).toBe(true);
  });
});
