import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi, testNow } from "../../../tools/test-support/api.ts";
import {
  decryptPush,
  makeDevice,
  makeVapidKeys,
} from "../../../packages/adapters/test/push-webpush/support.ts";
import { as, itemId, person, TODAY } from "./support.ts";
import { atKst, countOf, daysFrom, fakeKma, type FakeKma, KMA_KEY } from "./weather-support.ts";

const ZONES = readFileSync(
  join(import.meta.dirname, "../../../packages/domain/test/fixtures/kma-zones.json"),
  "utf8",
);

const MAPO = "11440";
const ULLEUNG = "47940";
const day = daysFrom(TODAY);

let api: StartedApi;
let boss: string;
let kma: FakeKma;
/** What each device's push service was sent, and how it answers now. */
const pushed: Array<{ endpoint: string; body: Uint8Array<ArrayBuffer>; headers: Headers }> = [];
let pushStatus = 201;
let device: Awaited<ReturnType<typeof makeDevice>>;

beforeAll(async () => {
  api = await startApi({
    weatherFetch: (url) => kma.fetch(url),
    kmaKey: KMA_KEY,
    vapid: { ...(await makeVapidKeys()), subject: "mailto:ops@example.com" },
    pushFetch: async (endpoint, init) => {
      const body = init.body;
      if (!(body instanceof Uint8Array)) throw new Error("the push body is bytes");
      pushed.push({ endpoint, body: new Uint8Array(body), headers: new Headers(init.headers) });
      return new Response(null, { status: pushStatus });
    },
  });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});
beforeEach(async () => {
  kma = fakeKma(ZONES, testNow);
  pushed.length = 0;
  pushStatus = 201;
  device = await makeDevice();
  await api.db.batch(
    [
      "forecast_short",
      "forecast_ultra",
      "forecast_uv",
      "forecast_mid",
      "region_zones",
      "weather_settings",
      "push_subscriptions",
      "rain_notices",
      "plan_items",
      "plan_series",
    ].map((table) => api.db.prepare(`DELETE FROM ${table}`)),
  );
});

interface Notice {
  id: string;
  plan: { kind: string; id?: string };
  title: string;
  on: string;
  start?: string;
  kind: string;
  source: string;
  dismissed: boolean;
}

const subscribe = (cookie: string, endpoint = "https://push.example.com/send/abc") =>
  as(api, cookie).write("POST", "/v1/push-subscriptions", {
    id: `psb_${itemId().slice(4)}`,
    endpoint,
    p256dh: device.publicKey,
    auth: device.auth,
  });
const addPlan = (cookie: string, body: Record<string, unknown>) => {
  const id = itemId();
  return as(api, cookie)
    .write("POST", "/v1/plan-items", {
      id,
      title: "한강 산책",
      category: "appointment",
      placement: { kind: "date", on: day(2) },
      outdoor: true,
      when: { kind: "timed", start: "14:00", end: "16:00" },
      ...body,
    })
    .then((reply) => {
      expect(reply.status).toBe(200);
      return id;
    });
};
const noticesOf = async (cookie: string): Promise<Array<Notice>> => {
  const got = await as(api, cookie).query("/v1/rain-notices");
  expect(got.status).toBe(200);
  return got.body.data.items;
};
const choose = (cookie: string, region = MAPO) =>
  as(api, cookie).write("PATCH", "/v1/profiles/me", { homeRegion: region });
const heardBy = async (at: number) => {
  const sent = pushed[at];
  if (sent === undefined) throw new Error("no notification was sent");
  return JSON.parse(await decryptPush(sent.body, device)) as {
    title: string;
    body?: string;
    url: string;
  };
};
/** A rainy afternoon on the third day, the one a plan at 14:00 is on. */
const rainOnThird = () => kma.weather.rain.set(day(2), { from: 12, until: 18, pop: 70 });

describe("weather: the devices", () => {
  test("weather.push.01: a device is given the public key to subscribe with, never the private one", async () => {
    const got = await as(api, boss).get("/v1/push-key");
    expect(got.status).toBe(200);
    expect(typeof got.body.data.publicKey).toBe("string");
    expect(JSON.stringify(got.body)).not.toContain("PRIVATE");
  });

  test("weather.push.02: a device is kept once for its address, gives its keys again when it subscribes again, and goes when it is taken away", async () => {
    const mine = await person(api, boss, "phone");
    const first = await subscribe(mine.cookie);
    expect(first.status).toBe(200);
    const again = await subscribe(mine.cookie);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect(await countOf(api, "push_subscriptions")).toBe(1);
    const listed = await as(api, mine.cookie).get("/v1/push-subscriptions");
    expect(listed.body.data.items).toEqual([
      { id: first.body.data.id, endpoint: "https://push.example.com/send/abc" },
    ]);
    expect(JSON.stringify(listed.body)).not.toContain(device.auth);
    const other = await person(api, boss, "tablet");
    expect((await as(api, other.cookie).get("/v1/push-subscriptions")).body.data.items).toEqual([]);
    const removed = await as(api, mine.cookie).write(
      "DELETE",
      `/v1/push-subscriptions/${first.body.data.id}`,
    );
    expect(removed.status).toBe(200);
    expect(await countOf(api, "push_subscriptions")).toBe(0);
  });

  test("weather.push.03: an address that is not https, or keys that are not keys, are refused", async () => {
    const mine = await person(api, boss, "badphone");
    const refused = await subscribe(mine.cookie, "http://push.example.com/send/abc");
    expect(refused.status).toBe(400);
    const keys = await as(api, mine.cookie).write("POST", "/v1/push-subscriptions", {
      id: `psb_${itemId().slice(4)}`,
      endpoint: "https://push.example.com/send/abc",
      p256dh: "not a key!",
      auth: device.auth,
    });
    expect(keys.status).toBe(400);
    expect(await countOf(api, "push_subscriptions")).toBe(0);
  });
});

describe("weather: rain notices", () => {
  test("weather.rain.08: rain forecast for an outdoor plan in the day after tomorrow is told once, on the device and in the app, and a plan that is not outdoors is not told", async () => {
    const me = await person(api, boss, "walker2");
    await subscribe(me.cookie);
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      const outdoor = await addPlan(me.cookie, {});
      await addPlan(me.cookie, { title: "도서관", outdoor: false });
      expect(await api.sendRainNotices()).toBe(1);
      expect(pushed).toHaveLength(1);
      expect(pushed[0]?.endpoint).toBe("https://push.example.com/send/abc");
      expect(pushed[0]?.headers.get("authorization")).toMatch(/^vapid /);
      const heard = await heardBy(0);
      expect(heard.title).toMatch(/'한강 산책'에 비 소식이 있어요\.$/);
      expect(heard).toMatchObject({ body: "다른 날로 옮길까요?", url: "/day" });
      const notices = await noticesOf(me.cookie);
      expect(notices).toEqual([
        {
          id: outdoor,
          plan: { kind: "item", id: outdoor },
          title: "한강 산책",
          on: day(2),
          start: "14:00",
          end: "16:00",
          kind: "rain",
          source: "short",
          dismissed: false,
        },
      ]);
      // the forecast comes again and says the same: no second notification
      await api.refreshWeather();
      expect(await api.sendRainNotices()).toBe(0);
      expect(pushed).toHaveLength(1);
    });
  });

  test("weather.rain.09: a plan with no rain at its time gets none, and a plan is not told another person's rain", async () => {
    const me = await person(api, boss, "dry");
    const you = await person(api, boss, "wet");
    await subscribe(me.cookie);
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      await choose(you.cookie);
      // rain in the afternoon, the plan is in the morning
      await addPlan(me.cookie, { when: { kind: "timed", start: "08:00", end: "09:00" } });
      await addPlan(you.cookie, {});
      expect(await noticesOf(me.cookie)).toEqual([]);
      expect(await noticesOf(you.cookie)).toHaveLength(1);
      expect(await api.sendRainNotices()).toBe(0);
    });
  });

  test("weather.rain.10: what is found at night is told at 08:15 the next morning, not at night", async () => {
    const me = await person(api, boss, "night");
    await subscribe(me.cookie);
    await atKst(TODAY, "20:15", async () => {
      await choose(me.cookie);
      await addPlan(me.cookie, {});
    });
    rainOnThird();
    await atKst(TODAY, "23:15", async () => {
      await api.refreshWeather();
      expect(await api.sendRainNotices()).toBe(0);
      expect(await noticesOf(me.cookie)).toHaveLength(1);
    });
    expect(pushed).toHaveLength(0);
    await atKst(day(1), "08:15", async () => {
      await api.refreshWeather();
      expect(await api.sendRainNotices()).toBe(1);
    });
    expect(pushed).toHaveLength(1);
  });

  test("weather.rain.11: a plan moved to another time and caught again is told again", async () => {
    const me = await person(api, boss, "mover");
    await subscribe(me.cookie);
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      const id = await addPlan(me.cookie, {});
      expect(await api.sendRainNotices()).toBe(1);
      const moved = await as(api, me.cookie).write("PATCH", `/v1/plan-items/${id}`, {
        when: { kind: "timed", start: "15:00", end: "17:00" },
      });
      expect(moved.status).toBe(200);
      expect(await api.sendRainNotices()).toBe(1);
      expect(pushed).toHaveLength(2);
    });
  });

  test("weather.rain.12: leaving a plan where it is takes the line away on every device and no notification is sent for it; a plan that has no notice is not found", async () => {
    const me = await person(api, boss, "stayer");
    const you = await person(api, boss, "other");
    await subscribe(me.cookie);
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      const id = await addPlan(me.cookie, {});
      const left = await as(api, me.cookie).write("POST", `/v1/rain-notices/${id}/dismiss`, {});
      expect(left.status).toBe(200);
      expect(left.body.data).toMatchObject({ id, dismissed: true });
      // another device of the same person
      const second = await signInAs(api.db, { id: me.id, email: "stayer@example.com" });
      expect((await noticesOf(second)).map((each) => each.dismissed)).toEqual([true]);
      expect(await api.sendRainNotices()).toBe(0);
      expect(pushed).toHaveLength(0);
      // somebody else's plan, and an id that is no plan
      const theirs = await as(api, you.cookie).write("POST", `/v1/rain-notices/${id}/dismiss`, {});
      expect(theirs.status).toBe(404);
      expect(theirs.body.error.code).toBe("PLAN_ITEM_NOT_FOUND");
      const none = await as(api, me.cookie).write(
        "POST",
        `/v1/rain-notices/${itemId()}/dismiss`,
        {},
      );
      expect(none.status).toBe(404);
    });
  });

  test("weather.rain.13: a push service that says the device is gone drops it, one that is down is tried again by the next run", async () => {
    const me = await person(api, boss, "flaky");
    await subscribe(me.cookie);
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      await addPlan(me.cookie, {});
      pushStatus = 503;
      expect(await api.sendRainNotices()).toBe(0);
      expect(await countOf(api, "rain_notices")).toBe(0);
      pushStatus = 201;
      expect(await api.sendRainNotices()).toBe(1);
    });
    const left = await person(api, boss, "left");
    await subscribe(left.cookie, "https://push.example.com/send/gone");
    await atKst(TODAY, "09:15", async () => {
      await choose(left.cookie);
      await addPlan(left.cookie, {});
      pushStatus = 410;
      expect(await api.sendRainNotices()).toBe(0);
      expect((await as(api, left.cookie).get("/v1/push-subscriptions")).body.data.items).toEqual(
        [],
      );
    });
  });

  test("weather.rain.14: for a plan beyond the short-term forecast the afternoon of the day is read, a wet morning does not catch an afternoon plan", async () => {
    const me = await person(api, boss, "farplan");
    kma.weather.midWet.add("6Pm");
    await atKst(TODAY, "18:15", async () => {
      await choose(me.cookie);
      const afternoon = await addPlan(me.cookie, {
        placement: { kind: "date", on: day(6) },
        when: { kind: "timed", start: "15:00", end: "17:00" },
      });
      await addPlan(me.cookie, {
        title: "아침 산책",
        placement: { kind: "date", on: day(6) },
        when: { kind: "timed", start: "08:00", end: "09:00" },
      });
      const notices = await noticesOf(me.cookie);
      expect(
        notices.map((each) => `${each.id === afternoon ? "afternoon" : each.title}:${each.source}`),
      ).toEqual(["afternoon:mid"]);
    });
  });

  test("weather.rain.15: where no land forecast answers for the place only the short-term days are read", async () => {
    const me = await person(api, boss, "island");
    kma.weather.midWet.add("6Pm");
    kma.weather.rain.set(day(2), { from: 12, until: 18, pop: 70 });
    await atKst(TODAY, "18:15", async () => {
      const place = { text: "울릉도", region: ULLEUNG };
      await addPlan(me.cookie, {
        title: "섬 산책",
        place,
        placement: { kind: "date", on: day(6) },
        when: { kind: "timed", start: "15:00", end: "17:00" },
      });
      const near = await addPlan(me.cookie, { title: "바닷가", place });
      await api.refreshWeather();
      expect((await noticesOf(me.cookie)).map((each) => each.id)).toEqual([near]);
    });
  });
  test("weather.rain.16: a plan put on another day is judged for that day: the trace it leaves has no notice, a dry day has none, and putting it back on the rainy day brings it", async () => {
    const me = await person(api, boss, "putter");
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      const first = await addPlan(me.cookie, {});
      expect((await noticesOf(me.cookie)).map((each) => each.id)).toEqual([first]);
      const move = (id: string, on: string) =>
        as(api, me.cookie).write("POST", `/v1/plan-items/${id}/move`, {
          newId: itemId(),
          to: { kind: "date", on },
          today: TODAY,
        });
      const dry = await move(first, day(3));
      expect(dry.status).toBe(200);
      expect(dry.body.data).toMatchObject({ outdoor: true, placement: { on: day(3) } });
      expect(await noticesOf(me.cookie)).toEqual([]);
      const back = await move(dry.body.data.id, day(2));
      expect(back.status).toBe(200);
      const found = await noticesOf(me.cookie);
      expect(found.map((each) => each.id)).toEqual([back.body.data.id]);
      expect(found[0]?.on).toBe(day(2));
    });
  });
  test("weather.rain.17: a move the server refuses leaves the plan where it was, and its notice with it", async () => {
    const me = await person(api, boss, "stuck");
    rainOnThird();
    await atKst(TODAY, "09:15", async () => {
      await choose(me.cookie);
      const id = await addPlan(me.cookie, {});
      const refused = await as(api, me.cookie).write("POST", `/v1/plan-items/${id}/move`, {
        newId: itemId(),
        to: { kind: "date", on: day(-3) },
        today: TODAY,
      });
      expect(refused.status).toBeGreaterThanOrEqual(400);
      expect((await noticesOf(me.cookie)).map((each) => each.id)).toEqual([id]);
    });
  });
});
