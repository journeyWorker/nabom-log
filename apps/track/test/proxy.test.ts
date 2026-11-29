import { describe, expect, test } from "vite-plus/test";
import { ASSET_HOST, INGEST_HOST, proxy, type Upstream } from "../src/index.ts";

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

describe("the PostHog proxy on track.chorok.day", () => {
  test("an event goes to the ingest host with its body and method, without the cookies of this domain", async () => {
    const { upstream, asked } = upstreamOf();
    const sent = new Request("https://track.chorok.day/i/v0/e/?ip=0&ver=1", {
      method: "POST",
      headers: { cookie: "session=secret", "content-type": "text/plain" },
      body: '{"event":"x"}',
    });
    const answer = await proxy(sent, upstream, ctx);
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
    await proxy(
      new Request("https://track.chorok.day/flags/?v=2", { method: "POST", body: "{}" }),
      upstream,
      ctx,
    );
    await proxy(
      new Request("https://track.chorok.day/s/?ver=1", { method: "POST", body: "{}" }),
      upstream,
      ctx,
    );
    expect(asked.map((request) => new URL(request.url).host)).toEqual([INGEST_HOST, INGEST_HOST]);
  });

  test("a script under /static comes from the asset host and is kept: the second ask is not sent on", async () => {
    const { upstream, asked } = upstreamOf();
    const ask = () =>
      proxy(new Request("https://track.chorok.day/static/recorder.js?v=1.455.4"), upstream, ctx);
    const first = await ask();
    await Promise.all(waiting);
    const second = await ask();
    expect(await first.text()).toBe("answer");
    expect(await second.text()).toBe("answer");
    expect(asked).toHaveLength(1);
    expect(asked[0]?.url).toBe(`https://${ASSET_HOST}/static/recorder.js?v=1.455.4`);
  });

  test("a script that the asset host refuses is not kept", async () => {
    const { upstream, kept } = upstreamOf(404);
    const answer = await proxy(
      new Request("https://track.chorok.day/static/nothing.js"),
      upstream,
      ctx,
    );
    await Promise.all(waiting);
    expect(answer.status).toBe(404);
    expect(kept.size).toBe(0);
  });
});
