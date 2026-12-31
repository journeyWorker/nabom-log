import { Effect } from "effect";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { logged, requestLineOf } from "../src/request-log.ts";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const MAC_EDGE =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";

const requestOf = (headers: Record<string, string>, url = "https://nabom.chorok.day/v1/whoami") =>
  new Request(url, { headers });

afterEach(() => vi.restoreAllMocks());

describe("the line the Worker logs for a request", () => {
  test("an installed app on an iPhone is told from a browser tab on Android, by build, contract and kind of browser and system", () => {
    const installed = requestLineOf(
      requestOf({ "user-agent": IPHONE_SAFARI, "x-nabom-client": "a1b2c3d;11;standalone" }),
      new Response(),
      7,
    );
    expect(installed).toMatchObject({
      status: 200,
      client_kind: "app",
      client_build: "a1b2c3d",
      client_contract: 11,
      client_mode: "standalone",
      browser: "safari",
      os: "ios",
    });
    const tab = requestLineOf(
      requestOf({ "user-agent": ANDROID_CHROME, "x-nabom-client": "a1b2c3d;11;browser" }),
      new Response(),
      7,
    );
    expect(tab).toMatchObject({ client_mode: "browser", browser: "chrome", os: "android" });
    expect(requestLineOf(requestOf({ "user-agent": MAC_EDGE }), new Response(), 7)).toMatchObject({
      browser: "edge",
      os: "macos",
    });
  });

  test("a request with no tag, or one the web app does not send, is a client of none and is served all the same", () => {
    for (const value of [
      undefined,
      "",
      "x",
      "a;b;c",
      "a1;11;kiosk",
      "a1;11;browser;more",
      "A B;11;browser",
    ]) {
      const line = requestLineOf(
        requestOf(
          value === undefined ? { "user-agent": "curl/8.7.1" } : { "x-nabom-client": value },
        ),
        new Response(),
        1,
      );
      expect(line, String(value)).toMatchObject({ client_kind: "none", browser: "other" });
      expect(line).not.toHaveProperty("client_build");
    }
  });

  test("the ids of the app's request and visit and the id of the answer are on the line, so it is found from either side; an id that is not one is left off", () => {
    const line = requestLineOf(
      requestOf({
        "x-request-id": "0198f3a1-7c2e-7a10-8000-1f2e3d4c5b6a",
        "x-nabom-session": "0198f3a0-1111-7222-8333-444455556666",
      }),
      new Response("{}", {
        headers: { "x-request-id": "req_0198f3a1-7c2e-7a10-8000-1f2e3d4c5b6a" },
      }),
      3,
    );
    expect(line).toMatchObject({
      request_id: "0198f3a1-7c2e-7a10-8000-1f2e3d4c5b6a",
      session_id: "0198f3a0-1111-7222-8333-444455556666",
      server_request_id: "req_0198f3a1-7c2e-7a10-8000-1f2e3d4c5b6a",
    });
    const odd = requestLineOf(
      requestOf({ "x-request-id": "someone@example.com" }),
      new Response(),
      3,
    );
    expect(odd).not.toHaveProperty("request_id");
  });

  test("the line holds no address, cookie, email or query and the answer is the app's own", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const request = requestOf(
      {
        "user-agent": IPHONE_SAFARI,
        cookie: "better-auth.session_token=secret",
        "cf-connecting-ip": "203.0.113.7",
        "x-nabom-client": "a1b2c3d;11;browser",
      },
      "https://nabom.chorok.day/v1/plan-items?cursor=abc&email=a@b.c",
    );
    let tick = 100;
    const answer = await Effect.runPromise(
      logged(
        request,
        () => Promise.resolve(new Response("{}", { status: 503 })),
        () => (tick += 7),
      ),
    );
    expect(answer.status).toBe(503);
    expect(log).toHaveBeenCalledOnce();
    const text = JSON.stringify(log.mock.calls[0]);
    expect(text).toContain('"path":"/v1/plan-items"');
    expect(text).toContain('"status":503');
    expect(text).toContain('"duration_ms":7');
    for (const secret of ["secret", "203.0.113.7", "a@b.c", "cursor", "Mozilla"])
      expect(text).not.toContain(secret);
  });
});
