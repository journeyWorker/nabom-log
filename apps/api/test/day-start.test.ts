import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi, testNow } from "../../../tools/test-support/api.ts";
import { startFakeGithub } from "../../../tools/test-support/github.ts";
import { send } from "./feedback-support.ts";
import { as, itemId, person, TODAY } from "./support.ts";
import { atKst, countOf, daysFrom, fakeKma, type FakeKma, KMA_KEY } from "./weather-support.ts";

const ZONES = readFileSync(
  join(import.meta.dirname, "../../../packages/domain/test/fixtures/kma-zones.json"),
  "utf8",
);
const MAPO = "11440";
const day = daysFrom(TODAY);

let api: StartedApi;
let boss: string;
let kma: FakeKma;

beforeAll(async () => {
  api = await startApi({
    weatherFetch: (url) => kma.fetch(url),
    kmaKey: KMA_KEY,
    github: startFakeGithub(testNow),
  });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});
beforeEach(async () => {
  kma = fakeKma(ZONES, testNow);
  await api.db.batch(
    ["forecast_short", "forecast_ultra", "forecast_uv", "forecast_mid", "plan_items"].map((table) =>
      api.db.prepare(`DELETE FROM ${table}`),
    ),
  );
});

const profileOf = async (cookie: string) =>
  (await as(api, cookie).get("/v1/profiles/me")).body.data;
const change = (cookie: string, body: Record<string, unknown>) =>
  as(api, cookie).write("PATCH", "/v1/profiles/me", { id: "me", ...body });
const startAt = async (name: string, hour?: number) => {
  const p = await person(api, boss, name);
  if (hour !== undefined) expect((await change(p.cookie, { dayStart: hour })).status).toBe(200);
  return p;
};

describe("day start: the hour a day begins at", () => {
  test("day.start.01: the day begins at six until it is chosen, the hour chosen is kept on every device, and the place and the hour are changed apart", async () => {
    const p = await startAt("dsa");
    expect(await profileOf(p.cookie)).toEqual({ id: "me", dayStart: 6 });
    const chosen = await change(p.cookie, { dayStart: 5 });
    expect(chosen.status).toBe(200);
    expect(chosen.body.data).toEqual({ id: "me", dayStart: 5 });
    const other = await signInAs(api.db, { id: p.id, email: "dsa@example.com" });
    expect(await profileOf(other)).toEqual({ id: "me", dayStart: 5 });
    await atKst(TODAY, "12:00", () => change(p.cookie, { homeRegion: MAPO }));
    expect(await profileOf(p.cookie)).toEqual({ id: "me", homeRegion: MAPO, dayStart: 5 });
    expect((await change(p.cookie, { dayStart: 0 })).body.data).toEqual({
      id: "me",
      homeRegion: MAPO,
      dayStart: 0,
    });
    const both = await atKst(TODAY, "12:00", () =>
      change(p.cookie, { dayStart: 23, homeRegion: "26110" }),
    );
    expect(both.body.data).toEqual({ id: "me", homeRegion: "26110", dayStart: 23 });
    // nobody else's hour moved
    const stranger = await startAt("dsb");
    expect(await profileOf(stranger.cookie)).toEqual({ id: "me", dayStart: 6 });
  });

  test("day.start.02: an hour that is not a whole hour from 0 to 23 is refused and the one before stays, nothing named is refused, and nobody signed in is refused", async () => {
    const p = await startAt("dsc", 4);
    for (const dayStart of [24, -1, 5.5, "6", null]) {
      const refused = await change(p.cookie, { dayStart });
      expect(refused.status).toBe(400);
      expect(refused.body.error.code).toBe("INPUT_INVALID");
    }
    const empty = await change(p.cookie, {});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("INPUT_INVALID");
    expect((await profileOf(p.cookie)).dayStart).toBe(4);
    expect(
      (await as(api).write("PATCH", "/v1/profiles/me", { id: "me", dayStart: 5 })).status,
    ).toBe(401);
    expect((await as(api).get("/v1/profiles/me")).status).toBe(401);
  });
});

describe("day start: the day a date is sent for", () => {
  const plan = (cookie: string, on: string) => {
    const id = itemId();
    return as(api, cookie)
      .write("POST", "/v1/plan-items", { id, title: "할 일", placement: { kind: "date", on } })
      .then(() => id);
  };
  const postpone = (cookie: string, id: string, today: string) =>
    as(api, cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: { kind: "date", on: day(5) },
      today,
    });

  test("day.start.03: the date a device sends may be a day from the person's own day: one who begins the day at 23 is a day behind at noon, one who begins at six is not", async () => {
    const late = await startAt("dsd", 23);
    const early = await startAt("dse", 6);
    await atKst(TODAY, "12:00", async () => {
      const lateId = await plan(late.cookie, day(0));
      // at noon the late one is in yesterday: tomorrow is two days from it
      expect((await postpone(late.cookie, lateId, day(1))).status).toBe(400);
      const refused = await postpone(late.cookie, lateId, day(1));
      expect(refused.body.error.field).toBe("/today");
      expect((await postpone(late.cookie, lateId, day(0))).status).toBe(200);
      const earlyId = await plan(early.cookie, day(0));
      expect((await postpone(early.cookie, earlyId, day(1))).status).toBe(200);
      const wrong = await plan(early.cookie, day(0));
      expect((await postpone(early.cookie, wrong, day(2))).status).toBe(400);
    });
  });

  test("day.start.04: the numbers of a month are as of the person's own day: the same date is refused for the one a day behind and read for the other", async () => {
    const late = await startAt("dsf", 23);
    const early = await startAt("dsg", 6);
    const read = (cookie: string, asOf: string) =>
      as(api, cookie).query("/v1/insights", {
        where: { month: { $eq: "2026-11" }, asOf: { $eq: asOf } },
      });
    await atKst(TODAY, "12:00", async () => {
      const refused = await read(late.cookie, day(1));
      expect(refused.status).toBe(400);
      expect(refused.body.error.field).toBe("/where/asOf");
      expect((await read(late.cookie, day(0))).status).toBe(200);
      expect((await read(early.cookie, day(1))).status).toBe(200);
    });
  });

  test("day.start.05: what is done in the small hours with yesterday's date is yesterday's, and the plans of today are not counted as done on it", async () => {
    const p = await startAt("dsh", 6);
    const id = await atKst(TODAY, "12:00", () => plan(p.cookie, day(0)));
    // 01:30 the next morning: before six it is still the day of the plan
    await atKst(day(1), "01:30", async () => {
      const done = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, {
        today: day(0),
      });
      expect(done.status).toBe(200);
      expect(done.body.data).toMatchObject({ outcome: "done", doneOn: day(0) });
      // two days from the person's day is a clock gone wrong, as it was
      const wrong = await plan(p.cookie, day(0));
      const refused = await as(api, p.cookie).write("POST", `/v1/plan-items/${wrong}/complete`, {
        today: day(2),
      });
      expect(refused.status).toBe(400);
    });
  });

  test("day.start.06: a report's day, which counts the day's limit, is the person's day: in the small hours it is yesterday for one who begins at six and today for one who begins at midnight", async () => {
    const six = await startAt("dsi", 6);
    const midnight = await startAt("dsj", 0);
    const dayOfReport = async (cookie: string): Promise<string | undefined> => {
      const sent = await send(api, cookie);
      expect(sent.reply.status).toBe(200);
      return (
        await api.db
          .prepare("SELECT day FROM feedback WHERE id = ?")
          .bind(sent.id)
          .first<{ day: string }>()
      )?.day;
    };
    await atKst(day(1), "01:30", async () => {
      expect(await dayOfReport(six.cookie)).toBe(day(0));
      expect(await dayOfReport(midnight.cookie)).toBe(day(1));
    });
  });
});

describe("day start: a plan in the small hours", () => {
  test("day.start.14: a plan before the hour the day begins is written on the day it belongs to and read from it, and a time that crosses midnight is still refused", async () => {
    const p = await startAt("dsm", 6);
    const add = (when: Record<string, unknown>) =>
      as(api, p.cookie).write("POST", "/v1/plan-items", {
        id: itemId(),
        title: "새벽 일정",
        category: "appointment",
        placement: { kind: "date", on: day(0) },
        when,
      });
    const made = await add({ kind: "timed", start: "01:00", end: "02:00" });
    expect(made.status).toBe(200);
    const read = await as(api, p.cookie).query("/v1/plan-items", {
      where: { on: { $eq: day(0) } },
    });
    expect(read.body.data.items).toMatchObject([
      { placement: { on: day(0) }, when: { kind: "timed", start: "01:00", end: "02:00" } },
    ]);
    const next = await as(api, p.cookie).query("/v1/plan-items", {
      where: { on: { $eq: day(1) } },
    });
    expect(next.body.data.items).toEqual([]);
    const crossing = await add({ kind: "timed", start: "23:00", end: "01:00" });
    expect(crossing.status).toBe(400);
    expect(crossing.body.error.code).toBe("INPUT_INVALID");
  });
});

describe("day start: the weather of the person's day", () => {
  const weatherOf = async (cookie: string) =>
    (await as(api, cookie).query("/v1/weather-days", { where: {} })).body.data.items as Array<{
      on: string;
      hours?: Array<{ hour: number; source?: string }>;
      now?: { temp?: number };
    }>;

  test("day.start.07: in the small hours the first day is the person's yesterday and it carries what is measured now; once the day begins it is today", async () => {
    const p = await startAt("dsk", 6);
    await atKst(day(1), "01:30", async () => {
      expect((await change(p.cookie, { homeRegion: MAPO })).status).toBe(200);
      const early = await weatherOf(p.cookie);
      expect(early[0]?.on).toBe(day(0));
      expect(early[0]?.now?.temp).toBe(4);
      // the hours after midnight are the next calendar day's
      expect(early[1]?.on).toBe(day(1));
      expect(early[1]?.hours?.[0]?.hour).toBeLessThan(6);
    });
    await atKst(day(1), "06:15", async () => {
      expect((await weatherOf(p.cookie))[0]?.on).toBe(day(1));
    });
  });
});

describe("day start: rain for the plans of the day", () => {
  test("day.start.08: a plan of yesterday's day at 23:00 has passed at 01:30 and brings no notice, one at 02:00 of the same day is the coming morning's and is judged by its forecast", async () => {
    const p = await startAt("dsl", 6);
    // rain in the evening of the day itself, which the forecast taken at noon holds and the one taken after midnight keeps
    kma.weather.rain.set(day(0), { from: 22, until: 24, pop: 80 });
    await atKst(day(0), "12:00", async () => {
      expect((await change(p.cookie, { homeRegion: MAPO })).status).toBe(200);
    });
    const add = (title: string, start: string, end: string) =>
      as(api, p.cookie).write("POST", "/v1/plan-items", {
        id: itemId(),
        title,
        category: "appointment",
        placement: { kind: "date", on: day(0) },
        outdoor: true,
        when: { kind: "timed", start, end },
      });
    await atKst(day(0), "12:00", async () => {
      expect((await add("밤 산책", "23:00", "23:30")).status).toBe(200);
      expect((await add("새벽 러닝", "02:00", "03:00")).status).toBe(200);
    });
    await atKst(day(1), "01:30", async () => {
      kma.weather.rain.set(day(1), { from: 0, until: 6, pop: 80 });
      kma.weather.ultraRain.set(`${day(1)}T02`, 80);
      await api.refreshWeather();
      const notices = (await as(api, p.cookie).query("/v1/rain-notices")).body.data.items;
      // the 23:00 plan has passed: the hours after midnight are counted from the day's own midnight
      expect(notices.map((each: { title: string }) => each.title)).toEqual(["새벽 러닝"]);
      // it did rain at 23:00 on the day: what keeps the plan out is that it has passed
      const kept = await api.db
        .prepare("SELECT body FROM forecast_short")
        .first<{ body: string }>();
      const hours: Array<{ on: string; hour: number; pty: number }> = JSON.parse(
        kept?.body ?? "{}",
      ).hours;
      expect(hours.find((each) => each.on === day(0) && each.hour === 23)?.pty).toBe(1);
      expect(notices[0]).toMatchObject({ on: day(0), start: "02:00", kind: "rain" });
    });
    expect(await countOf(api, "plan_items")).toBe(2);
  });
});
