import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { context, feedbackId } from "./feedback-support.ts";
import { as, itemId, TODAY, uuid7 } from "./support.ts";
import { daysFrom, weatherOf } from "./weather-support.ts";

let api: StartedApi;
let boss: string;
const calls: Array<string> = [];

beforeAll(async () => {
  // a deployment that has been given no key for the weather service and no key pair for notifications
  api = await startApi({
    weatherFetch: (url) => {
      calls.push(url);
      return Promise.resolve(new Response("unexpected", { status: 500 }));
    },
  });
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

describe("weather: a deployment with no keys", () => {
  test("weather.unset.01: the weather is empty, not an error; the service is not asked without a key; plans are written as ever", async () => {
    const chosen = await as(api, boss).write("PATCH", "/v1/profiles/me", { homeRegion: "11440" });
    expect(chosen.status).toBe(200);
    const days = await weatherOf(api, boss);
    expect(days.status).toBe(200);
    expect(days.body.data.items).toEqual([]);
    expect(calls).toEqual([]);
    const added = await as(api, boss).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "산책",
      category: "todo",
      placement: { kind: "date", on: daysFrom(TODAY)(1) },
      outdoor: true,
    });
    expect(added.status).toBe(200);
    expect(await api.refreshWeather()).toMatchObject({ short: 0, uv: 0, mid: 0 });
    expect(await api.sendRainNotices()).toBe(0);
  });

  test("weather.unset.02: with no key pair a device is given no public key, and nothing is sent", async () => {
    const key = await as(api, boss).get("/v1/push-key");
    expect(key.status).toBe(200);
    expect(key.body.data).toEqual({});
  });
});

// here and not beside the other reports: the app of this file is one with no credentials for GitHub
describe("a server without GitHub", () => {
  test("app.feedback.13: a server with no credentials for GitHub answers 503 with Retry-After and keeps nothing", async () => {
    const response = await fetch(`${api.url}/v1/feedback-reports`, {
      method: "POST",
      headers: {
        cookie: boss,
        "content-type": "application/json",
        "idempotency-key": uuid7(),
      },
      body: JSON.stringify({
        id: feedbackId(),
        kind: "idea",
        text: "받을 수 없을 때",
        context: context(),
      }),
    });
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).not.toBeNull();
    expect(
      (await response.json<{ error: { code: string; retryable: boolean } }>()).error,
    ).toMatchObject({ code: "FEEDBACK_UNAVAILABLE", retryable: true });
    const kept = await api.db.prepare("SELECT count(*) AS n FROM feedback").first<{ n: number }>();
    expect(kept?.n).toBe(0);
  });
});
