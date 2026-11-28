import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, journalOf, TODAY } from "./support.ts";
import { make as makeRoutine, restsOf, routinesOf, useApi } from "./routine-support.ts";

/** The public calendar as Google gives it, the events from 2025 to 2026 (trimmed from the real file). */
const GOOGLE = readFileSync(join(import.meta.dirname, "fixtures", "kr-holidays.ics"), "utf8");

let api: StartedApi;
let boss: string;
/** What the public calendar answers now: each test says. */
let answer: () => Promise<Response>;
/** The addresses the server asked for. */
const asked: Array<string> = [];

const calendar = (text: string) => () =>
  Promise.resolve(new Response(text, { headers: { "content-type": "text/calendar" } }));

beforeAll(async () => {
  api = await startApi({
    holidayFetch: (url) => {
      asked.push(url);
      return answer();
    },
  });
  useApi(api);
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});
beforeEach(async () => {
  await api.db.prepare("DELETE FROM holidays").run();
  answer = calendar(GOOGLE);
});

interface Row {
  id: string;
  on: string;
  name: string;
}

const holidays = async (where?: unknown, search = "") => {
  const got = await as(api, boss).query(
    "/v1/holidays",
    where === undefined ? {} : { where },
    search,
  );
  expect(got.status).toBe(200);
  return got.body.data as { items: Array<Row>; nextCursor?: string };
};
const names = async (day: string): Promise<Array<string>> =>
  (await holidays({ on: { $eq: day } })).items.map((row) => row.name);

/** A calendar with the holidays given as `[first day, last day (excluded), name, description]`. */
const ics = (events: ReadonlyArray<readonly [string, string, string, string]>): string =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...events.flatMap(([start, end, name, description]) => [
      "BEGIN:VEVENT",
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `DESCRIPTION:${description}`,
      `SUMMARY:${name}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");

describe("holiday: the red days of South Korea", () => {
  test("schedule.holiday.01: the table has the election days and Labour Day and not Arbor Day", async () => {
    const done = await api.refreshHolidays();
    expect(done.kind).toBe("replaced");
    // no account and no key: the public address of the calendar, and nothing else
    expect(asked).toEqual([
      "https://calendar.google.com/calendar/ical/ko.south_korea%23holiday%40group.v.calendar.google.com/public/basic.ics",
    ]);
    expect(await names("2025-06-03")).toEqual(["대통령 선거"]);
    expect(await names("2026-06-03")).toEqual(["지방선거일"]);
    expect(await names("2026-05-01")).toEqual(["노동절"]);
    expect(await names("2026-04-05")).toEqual([]);
  });

  test("schedule.holiday.02: a day that is only remembered is not red", async () => {
    await api.refreshHolidays();
    const all = (await holidays()).items.map((row) => row.name);
    for (const remembered of [
      "식목일",
      "어버이날",
      "스승의날",
      "국군의날",
      "크리스마스 이브",
      "섣달 그믐날",
    ])
      expect(all).not.toContain(remembered);
    expect(all).toContain("크리스마스");
    // Labour Day of 2025 was only remembered and that of 2026 is a holiday: the calendar says which, each year
    expect(await names("2025-05-01")).toEqual([]);
    // the remembered days are in the calendar the server took: they are left out, not missing
    expect(GOOGLE).toContain("식목일");
  });

  test("schedule.holiday.03: names are tidied by the server and the rest are the calendar's own", async () => {
    answer = calendar(
      ics([
        ["20260101", "20260102", "새해첫날", "공휴일"],
        ["20260301", "20260302", "삼일절", "공휴일"],
        ["20260302", "20260303", "쉬는 날 삼일절", "공휴일"],
        ["20250909", "20250910", "추석 (대체공휴일)", "공휴일"],
        ["20250506", "20250507", "석가탄신일 대체공휴일", "공휴일"],
        ["20260524", "20260525", "부처님오신날", "공휴일"],
      ]),
    );
    await api.refreshHolidays();
    expect(await names("2026-01-01")).toEqual(["새해 첫날"]);
    expect(await names("2026-03-01")).toEqual(["삼일절"]);
    expect(await names("2026-03-02")).toEqual(["대체공휴일"]);
    expect(await names("2025-09-09")).toEqual(["대체공휴일"]);
    expect(await names("2025-05-06")).toEqual(["대체공휴일"]);
    expect(await names("2026-05-24")).toEqual(["부처님오신날"]);
  });

  test("schedule.holiday.04: a failed fetch keeps the table and a later good one replaces it", async () => {
    await api.refreshHolidays();
    const before = (await holidays()).items;
    expect(before.length).toBeGreaterThan(20);
    const wrong: ReadonlyArray<() => Promise<Response>> = [
      () => Promise.resolve(new Response("busy", { status: 503 })),
      () => Promise.reject(new Error("no network")),
      calendar("<html>moved</html>"),
      calendar(ics([["20260404", "20260405", "식목일", "기념일\\n기념일을 숨기려면"]])),
      calendar(""),
    ];
    for (const failing of wrong) {
      answer = failing;
      expect((await api.refreshHolidays()).kind).toBe("kept");
      expect((await holidays()).items).toEqual(before);
    }
    answer = calendar(ics([["20270101", "20270102", "새해첫날", "공휴일"]]));
    expect((await api.refreshHolidays()).kind).toBe("replaced");
    expect((await holidays()).items.map((row) => `${row.on} ${row.name}`)).toEqual([
      "2027-01-01 새해 첫날",
    ]);
  });

  test("schedule.holiday.05: asking again each day leaves each holiday once and takes away one that is gone", async () => {
    await api.refreshHolidays();
    const first = (await holidays()).items;
    await api.refreshHolidays();
    expect((await holidays()).items).toEqual(first);
    answer = calendar(
      ics([
        ["20260501", "20260502", "노동절", "공휴일"],
        ["20260505", "20260506", "어린이날", "공휴일"],
      ]),
    );
    await api.refreshHolidays();
    expect(await names("2026-05-01")).toEqual(["노동절"]);
    answer = calendar(ics([["20260505", "20260506", "어린이날", "공휴일"]]));
    await api.refreshHolidays();
    expect(await names("2026-05-01")).toEqual([]);
    expect(await names("2026-05-05")).toEqual(["어린이날"]);
  });

  test("schedule.holiday.06: a month is read in the order of the days, two holidays of one day are both there, and a page goes on", async () => {
    await api.refreshHolidays();
    const may = (await holidays({ on: { $gte: "2026-05-01", $lte: "2026-05-31" } })).items;
    expect(may.map((row) => `${row.on} ${row.name}`)).toEqual([
      "2026-05-01 노동절",
      "2026-05-05 어린이날",
      "2026-05-24 부처님오신날",
      "2026-05-25 대체공휴일",
    ]);
    expect(await names("2025-05-05")).toEqual(["부처님오신날", "어린이날"]);
    const seen: Array<string> = [];
    let search = "?limit=2";
    for (let page = 0; page < 40; page += 1) {
      const got = await holidays({ on: { $gte: "2025-05-01", $lte: "2025-05-31" } }, search);
      seen.push(...got.items.map((row) => `${row.on} ${row.name}`));
      if (got.nextCursor === undefined) break;
      search = `?limit=2&cursor=${got.nextCursor}`;
    }
    expect(seen).toEqual([
      "2025-05-05 부처님오신날",
      "2025-05-05 어린이날",
      "2025-05-06 대체공휴일",
    ]);
  });

  test("schedule.holiday.07: a day with no holiday and a day outside the table are an empty list, a wrong question is refused and no login is refused", async () => {
    await api.refreshHolidays();
    expect(await names("2026-05-06")).toEqual([]);
    expect(await names("2031-05-05")).toEqual([]);
    const unknown = await as(api, boss).query("/v1/holidays", {
      where: { name: { $eq: "노동절" } },
    });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error).toMatchObject({ code: "QUERY_INVALID", field: "/where/name" });
    const nobody = await as(api).query("/v1/holidays", {});
    expect(nobody.status).toBe(401);
    expect(nobody.body.error.code).toBe("AUTH_REQUIRED");
  });

  test("schedule.holiday.08: with no table yet the list is empty and there is no error", async () => {
    const empty = await as(api, boss).query("/v1/holidays", {});
    expect(empty.status).toBe(200);
    expect(empty.body.ok).toBe(true);
    expect(empty.body.data.items).toEqual([]);
    expect(empty.body.data.nextCursor).toBeUndefined();
    answer = () => Promise.resolve(new Response("busy", { status: 503 }));
    await api.refreshHolidays();
    expect((await as(api, boss).query("/v1/holidays", {})).body.data.items).toEqual([]);
  });

  test("schedule.holiday.09: a holiday does not rest a routine or move a plan", async () => {
    const routine = await makeRoutine(
      { id: "usr_boss", cookie: boss },
      "산책",
      [0, 1, 2, 3, 4, 5, 6],
    );
    const plan = itemId();
    const made = await as(api, boss).write("POST", "/v1/plan-items", {
      id: plan,
      title: "빨래",
      placement: { kind: "date", on: TODAY },
    });
    expect(made.status).toBe(200);
    const journal = (await journalOf(api, "usr_boss")).length;
    const routines = await routinesOf({ id: "usr_boss", cookie: boss });
    answer = calendar(ics([[TODAY.replaceAll("-", ""), "20261126", "공휴일 시험", "공휴일"]]));
    await api.refreshHolidays();
    expect(await names(TODAY)).toEqual(["공휴일 시험"]);
    expect(await journalOf(api, "usr_boss")).toHaveLength(journal);
    expect(await routinesOf({ id: "usr_boss", cookie: boss })).toEqual(routines);
    expect(routines.map((row) => row.id)).toContain(routine);
    expect(await restsOf({ id: "usr_boss", cookie: boss })).toEqual([]);
    const day = await as(api, boss).query("/v1/plan-items", {
      where: { on: { $eq: TODAY } },
    });
    expect(day.body.data.items).toMatchObject([
      { id: plan, placement: { kind: "date", on: TODAY }, outcome: "open" },
    ]);
  });

  test("schedule.holiday.11: a calendar over half a megabyte is a failure and the table is kept", async () => {
    await api.refreshHolidays();
    const before = (await holidays()).items;
    const big = `${ics([["20270101", "20270102", "새해첫날", "공휴일"]]).replace("END:VCALENDAR", `X-PAD:${"가".repeat(200_000)}\r\nEND:VCALENDAR`)}`;
    expect(new TextEncoder().encode(big).length).toBeGreaterThan(512 * 1024);
    answer = calendar(big);
    expect((await api.refreshHolidays()).kind).toBe("kept");
    expect((await holidays()).items).toEqual(before);
  });

  test("schedule.holiday.12: an event of more than fourteen days is not a holiday and one of fourteen is", async () => {
    answer = calendar(
      ics([
        ["20260101", "20260102", "새해첫날", "공휴일"],
        ["20260201", "20260215", "열나흘", "공휴일"],
        ["20260301", "20260316", "열닷새", "공휴일"],
        ["20260401", "99991231", "끝없는 날", "공휴일"],
      ]),
    );
    expect((await api.refreshHolidays()).kind).toBe("replaced");
    const all = (await holidays()).items;
    expect(all.filter((row) => row.name === "열나흘")).toHaveLength(14);
    expect(all.map((row) => row.name)).not.toContain("열닷새");
    expect(all.map((row) => row.name)).not.toContain("끝없는 날");
    expect(await names("2026-01-01")).toEqual(["새해 첫날"]);
  });
});
