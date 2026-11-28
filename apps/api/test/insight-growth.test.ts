import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { atDay, complete, monthOf, plan, postpone } from "./insight-support.ts";
import { as, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

type Who = Awaited<ReturnType<typeof person>>;

const routine = async (p: Who, name: string, days: ReadonlyArray<number>, madeOn: string) => {
  const id = `rtn_${uuid7()}`;
  const made = await atDay(madeOn, () =>
    as(api, p.cookie).write("POST", "/v1/routines", {
      id,
      name,
      color: "green",
      days,
      today: madeOn,
    }),
  );
  expect(made.status).toBe(200);
  return id;
};

const stick = async (p: Who, routineId: string, on: string) => {
  const made = await as(api, p.cookie).write("POST", "/v1/stickers", {
    id: `stk_${uuid7()}`,
    routineId,
    on,
    today: TODAY,
  });
  expect(made.status).toBe(200);
  return made.body.data;
};

const mood = (p: Who, on: string, emotionId: string) =>
  as(api, p.cookie).write("POST", `/v1/days/${on}/mood`, { emotionId, today: TODAY });

const [PROUD, HAPPY, , , , , TIRED] = DEFAULT_EMOTIONS.map((each) => each.id);

describe("routines in a month", () => {
  test("insight.growth.01: a day off and a bonus are in neither count of a routine's days", async () => {
    const p = await person(api, boss, "ig1");
    // Monday, Wednesday, Friday, made on Monday the 16th: the occurrences are the 16th, 18th, 20th, 23rd and the 25th
    const id = await routine(p, "운동", [1, 3, 5], "2026-11-16");
    await stick(p, id, "2026-11-16");
    await stick(p, id, "2026-11-20");
    expect((await stick(p, id, "2026-11-24")).kind).toBe("more");
    const rest = await as(api, p.cookie).write("POST", "/v1/rest-periods", {
      id: `rst_${uuid7()}`,
      routines: [id],
      from: TODAY,
      to: TODAY,
      today: TODAY,
    });
    expect(rest.status).toBe(200);
    expect((await monthOf(api, p, "2026-11", ["routines"])).routines).toEqual([
      { routineId: id, occurrences: 4, stuck: 2 },
    ]);
  });

  test("insight.growth.02: a routine with no occurrence in the month is not in the answer", async () => {
    const p = await person(api, boss, "ig2");
    const early = await routine(p, "아침", [1, 3, 5], "2026-11-16");
    // made today, a Wednesday, for Mondays: its first occurrence is next week
    await routine(p, "월요일", [1], TODAY);
    const got = await monthOf(api, p, "2026-11", ["routines"]);
    expect(got.routines?.map((each) => each.routineId)).toEqual([early]);
    expect((await monthOf(api, p, "2026-10", ["routines"])).routines).toEqual([]);
  });
});

describe("plans in a month", () => {
  test("insight.growth.03: a plan postponed twice is one of the plans where it ended, and taken up again in the month it was done", async () => {
    const p = await person(api, boss, "ig3");
    const first = await plan(api, p, "2026-11-05");
    const second = await atDay("2026-11-05", () =>
      postpone(api, p, first, "2026-11-10", "2026-11-05"),
    );
    const third = await atDay("2026-11-10", () =>
      postpone(api, p, second.body.data.id, "2026-11-18", "2026-11-10"),
    );
    expect((await complete(api, p, third.body.data.id)).status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toMatchObject({
      planned: 1,
      done: 1,
      open: 0,
      recovered: 1,
      bonus: 0,
    });
  });

  test("insight.growth.04: a plan on the someday list and one done before its day are not of the plans", async () => {
    const p = await person(api, boss, "ig4");
    const later = await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: `itm_${uuid7()}`,
      title: "언젠가",
      placement: { kind: "someday" },
    });
    expect(later.status).toBe(200);
    expect((await complete(api, p, await plan(api, p, "2026-11-28"))).status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toMatchObject({
      planned: 0,
      done: 0,
      open: 0,
      recovered: 0,
      bonus: 1,
    });
  });
});

describe("moods in a month", () => {
  test("insight.growth.05: the top mood is the one with most days, and a hidden emotion's days are counted", async () => {
    const p = await person(api, boss, "ig5");
    for (const on of ["2026-11-02", "2026-11-03", "2026-11-04"]) await mood(p, on, PROUD ?? "");
    await mood(p, "2026-11-05", TIRED ?? "");
    await as(api, p.cookie).write("POST", `/v1/emotions/${TIRED}/hide`, { today: TODAY });
    const got = await monthOf(api, p, "2026-11", ["moods"]);
    expect(got.moods).toEqual([
      { emotionId: PROUD, days: 3 },
      { emotionId: TIRED, days: 1 },
    ]);
    expect(got.topMood).toBe(PROUD);
  });

  test("insight.growth.06: a month with no mood has neither a list nor a top, and a tie goes to the emotion that comes first", async () => {
    const p = await person(api, boss, "ig6");
    const none = await monthOf(api, p, "2026-11", ["moods"]);
    expect(none.moods).toEqual([]);
    expect("topMood" in none).toBe(false);
    await mood(p, "2026-11-02", HAPPY ?? "");
    await mood(p, "2026-11-03", PROUD ?? "");
    expect((await monthOf(api, p, "2026-11", ["moods"])).topMood).toBe(PROUD);
    const order = (await as(api, p.cookie).get("/v1/emotions")).body.data.items.map(
      (each: { id: string }) => each.id,
    );
    const moved = [HAPPY, ...order.filter((id: string) => id !== HAPPY)];
    await as(api, p.cookie).write("POST", "/v1/emotions/reorder", { order: moved, today: TODAY });
    expect((await monthOf(api, p, "2026-11", ["moods"])).topMood).toBe(HAPPY);
  });

  test("insight.growth.07: a plan put on someday and promoted to a day, then done, is taken up again", async () => {
    const p = await person(api, boss, "ig7");
    const first = await plan(api, p, "2026-11-05");
    const parked = await atDay("2026-11-05", () =>
      as(api, p.cookie).write("POST", `/v1/plan-items/${first}/move`, {
        newId: `itm_${uuid7()}`,
        to: { kind: "someday" },
        today: "2026-11-05",
      }),
    );
    expect(parked.status).toBe(200);
    const back = await atDay("2026-11-08", () =>
      postpone(api, p, parked.body.data.id, "2026-11-12", "2026-11-08"),
    );
    expect(back.status).toBe(200);
    expect((await complete(api, p, back.body.data.id)).status).toBe(200);
    expect(await monthOf(api, p, "2026-11")).toMatchObject({ planned: 1, done: 1, recovered: 1 });
  });
});
