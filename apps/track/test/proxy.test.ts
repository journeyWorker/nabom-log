import { Effect } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { ASSET_HOST, INGEST_HOST, MAX_BODY_BYTES, proxy, type Upstream } from "../src/proxy.ts";

/** An upstream that answers `status` and keeps what was asked of it, with a cache that holds what was put in it. */
const upstreamOf = (status = 200) => {
  const asked: Request[] = [];
  const kept = new Map<string, Response>();
  const upstream: Upstream = {
    fetch: (request) => {
      asked.push(request);
      return Promise.resolve(new Response("answer", { status }));
    },
    cache: {
      match: (request) => Promise.resolve(kept.get(new Request(request).url)?.clone()),
      put: (request, response) => {
        kept.set(new Request(request).url, response);
        return Promise.resolve();
      },
    },
  };
  return { upstream, asked, kept };
};

const waiting: Promise<unknown>[] = [];
const ctx = { waitUntil: (promise: Promise<unknown>) => void waiting.push(promise) };

/** One request through the proxy, as the Worker's entry runs it. */
const ask = (request: Request, upstream: Upstream) =>
  Effect.runPromise(proxy(request, upstream, ctx));

describe("the PostHog proxy on track.chorok.day", () => {
  test("an event goes to the ingest host with its body and method, without the cookies of this domain", async () => {
    const { upstream, asked } = upstreamOf();
    const sent = new Request("https://track.chorok.day/i/v0/e/?ip=0&ver=1", {
      method: "POST",
      headers: { cookie: "session=secret", "content-type": "text/plain" },
      body: '{"event":"x"}',
    });
    const answer = await ask(sent, upstream);
    expect(answer.status).toBe(200);
    expect(asked).toHaveLength(1);
    const [forwarded] = asked;
    expect(forwarded?.url).toBe(`https://${INGEST_HOST}/i/v0/e/?ip=0&ver=1`);
    expect(forwarded?.method).toBe("POST");
    expect(forwarded?.headers.get("cookie")).toBeNull();
    expect(forwarded?.headers.get("content-type")).toBe("text/plain");
    expect(await forwarded?.text()).toBe('{"event":"x"}');
  });

  test("the flags question and a recording go to the ingest host too", async () => {
    const { upstream, asked } = upstreamOf();
    await ask(
      new Request("https://track.chorok.day/flags/?v=2", { method: "POST", body: "{}" }),
      upstream,
    );
    await ask(
      new Request("https://track.chorok.day/s/?ver=1", { method: "POST", body: "{}" }),
      upstream,
    );
    expect(asked.map((request) => new URL(request.url).host)).toEqual([INGEST_HOST, INGEST_HOST]);
  });

  test("a script under /static comes from the asset host and is kept: the second ask is not sent on", async () => {
    const { upstream, asked } = upstreamOf();
    const script = () =>
      ask(new Request("https://track.chorok.day/static/recorder.js?v=1.455.4"), upstream);
    const first = await script();
    await Promise.all(waiting);
    const second = await script();
    expect(await first.text()).toBe("answer");
    expect(await second.text()).toBe("answer");
    expect(asked).toHaveLength(1);
    expect(asked[0]?.url).toBe(`https://${ASSET_HOST}/static/recorder.js?v=1.455.4`);
  });

  test("a script that the asset host refuses is not kept", async () => {
    const { upstream, kept } = upstreamOf(404);
    const answer = await ask(new Request("https://track.chorok.day/static/nothing.js"), upstream);
    await Promise.all(waiting);
    expect(answer.status).toBe(404);
    expect(kept.size).toBe(0);
  });

  test("a path PostHog has and the app does not use is not forwarded, nor a method it does not use, nor a body larger than a recording", async () => {
    const { upstream, asked } = upstreamOf();
    for (const path of ["/", "/api/projects/1/", "/admin", "/i/v1/logs", "/static"]) {
      const refused = await ask(new Request(`https://track.chorok.day${path}`), upstream);
      expect(refused.status, path).toBe(404);
    }
    const put = await ask(
      new Request("https://track.chorok.day/e/", { method: "PUT", body: "{}" }),
      upstream,
    );
    expect(put.status).toBe(405);
    const large = await ask(
      new Request("https://track.chorok.day/s/", {
        method: "POST",
        headers: { "content-length": String(MAX_BODY_BYTES + 1) },
        body: "{}",
      }),
      upstream,
    );
    expect(large.status).toBe(413);
    expect(asked).toEqual([]);
  });

  test("a script is asked for without the cookies of this domain too, and a host that does not answer is a 502, not a crash", async () => {
    const { upstream, asked } = upstreamOf();
    await ask(
      new Request("https://track.chorok.day/static/array.js", { headers: { cookie: "a=b" } }),
      upstream,
    );
    expect(asked[0]?.headers.get("cookie")).toBeNull();
    const down: Upstream = { ...upstream, fetch: () => Promise.reject(new TypeError("network")) };
    const answer = await ask(
      new Request("https://track.chorok.day/flags/?v=2", { method: "POST", body: "{}" }),
      down,
    );
    expect(answer.status).toBe(502);
  });
});
