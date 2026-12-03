/**
 * What the deployed Worker answers for a path that is not one of its server's (QA 2026.12.03-9 P1-1): the Worker of
 * `wrangler.jsonc` as wrangler runs it on this machine (its routing of static assets, `run_worker_first`, the entry),
 * over a folder of a build of two files. A file the build does not have is `404`, whoever asks for it: a service worker
 * filling its cache with a script that is gone must fail, not keep the app's page under the script's name. The app's
 * page is what a navigation to one of its screens gets, and the server's paths are the server's, navigation or not.
 */
import { request } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { unstable_startWorker } from "wrangler";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { TEST_OPERATORS, TEST_SECRET } from "../../../tools/test-support/api.ts";

const CONFIG = resolve(import.meta.dirname, "../wrangler.jsonc");
const PAGE = "<!doctype html><title>나봄로그</title>";

let assets = "";
beforeAll(() => {
  assets = mkdtempSync(join(tmpdir(), "nabom-assets-"));
  mkdirSync(join(assets, "assets"));
  writeFileSync(join(assets, "index.html"), PAGE);
  writeFileSync(join(assets, "assets", "index-a1b2.js"), "export {};");
});
afterAll(() => {
  if (assets !== "") rmSync(assets, { recursive: true, force: true });
});

/** The secrets the app reads as it starts (`cf` sets them on the deployed Workers). */
const secrets = Object.fromEntries(
  Object.entries({
    BETTER_AUTH_SECRET: TEST_SECRET,
    GOOGLE_CLIENT_ID: "test-client",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
    OPERATOR_EMAILS: TEST_OPERATORS,
  }).map(([name, value]) => [name, { type: "plain_text" as const, value }]),
);

/** What the test uses of the Worker wrangler runs (wrangler does not export the type by name). */
interface RunningWorker {
  readonly ready: Promise<void>;
  readonly url: Promise<URL>;
  dispose(): Promise<void>;
}

/**
 * How a browser asks: a page opened by its address (`navigate`), a script a page or a service worker loads, a `fetch`;
 * `none`: a browser that says nothing of it (an address with no HTTPS, an old in-app web view), which says what it takes.
 */
type Mode = "navigate" | "no-cors" | "cors" | "none";

for (const [name, entry, env] of [
  ["the dev Worker", "src/main-qa.ts", undefined],
  ["the production Worker", "src/main.ts", "production"],
] as const)
  describe(`${name}: the build's files, the app's page and the server's paths`, () => {
    let worker: RunningWorker | undefined;
    beforeAll(async () => {
      worker = await unstable_startWorker({
        config: CONFIG,
        ...(env === undefined ? {} : { env }),
        entrypoint: resolve(import.meta.dirname, "..", entry),
        assets,
        bindings: secrets,
        dev: {
          server: { hostname: "127.0.0.1", port: 0 },
          inspector: false,
          persist: false,
          watch: false,
          logLevel: "none",
        },
      });
      await worker.ready;
    }, 60_000);
    afterAll(async () => {
      await worker?.dispose();
    });

    /* `fetch` sets `Sec-Fetch-Mode` itself (`cors`), as a browser does for a script's `fetch`: the browser's other requests are written out as it sends them */
    const ask = async (
      path: string,
      mode: Mode,
      { method = "GET", accept = mode === "navigate" ? "text/html" : "*/*" } = {},
    ) => {
      if (worker === undefined) throw new Error("the Worker did not start");
      const url = new URL(path, await worker.url).href;
      return new Promise<{ status: number; type: string; body: string }>((done, fail) => {
        const asked = request(
          url,
          {
            method,
            headers: mode === "none" ? { accept } : { "sec-fetch-mode": mode, accept },
          },
          (response) => {
            let body = "";
            response.setEncoding("utf8");
            response.on("data", (chunk: string) => (body += chunk));
            response.on("end", () =>
              done({
                status: response.statusCode ?? 0,
                type: response.headers["content-type"] ?? "",
                body,
              }),
            );
          },
        );
        asked.on("error", fail);
        asked.end();
      });
    };

    test("app.pwa.20: a script of the build is the script", async () => {
      const script = await ask("/assets/index-a1b2.js", "no-cors");
      expect(script.status).toBe(200);
      expect(script.type).toContain("javascript");
    });

    test("app.pwa.20: a script the build does not have is 404 and never the app's page, for a page or a service worker that loads it", async () => {
      for (const mode of ["no-cors", "cors"] as const) {
        const gone = await ask("/assets/index-gone.js", mode);
        expect({ mode, status: gone.status }).toEqual({ mode, status: 404 });
        expect(gone.body).not.toContain(PAGE);
      }
    });

    test("app.pwa.20: a file that is not a screen and not in the build is 404", async () => {
      for (const path of ["/version.json", "/icons/gone.png", "/sw-gone.js"]) {
        const gone = await ask(path, "cors");
        expect({ path, status: gone.status }).toEqual({ path, status: 404 });
        expect(gone.body).not.toContain(PAGE);
      }
    });

    test("app.pwa.20: a screen opened by its address is the app's page", async () => {
      for (const path of ["/", "/day/2026-12-03", "/day/2026-12-03/review", "/someday"]) {
        const page = await ask(path, "navigate");
        expect({ path, status: page.status }).toEqual({ path, status: 200 });
        expect(page.type).toContain("text/html");
        expect(page.body).toBe(PAGE);
      }
    });

    test("app.pwa.20: the server's paths are the server's, a navigation to one too", async () => {
      const status = await ask("/v1/status", "cors");
      expect(status.status).toBe(200);
      expect(status.type).toContain("application/json");
      // Google sends the browser back to the sign-in's callback: a navigation the server answers, not the app's page
      const callback = await ask("/api/auth/callback/google", "navigate");
      expect(callback.body).not.toBe(PAGE);
      const unknown = await ask("/v1/no-such-route", "navigate");
      expect(unknown.status).toBe(404);
      expect(unknown.type).toContain("application/json");
    });

    test("app.pwa.26: a screen opened by a browser that does not say it navigates, and takes HTML, is the app's page", async () => {
      for (const path of ["/day", "/day/2026-12-03", "/login", "/someday/write/schedule"]) {
        const page = await ask(path, "none", {
          accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        });
        expect({ path, status: page.status }).toEqual({ path, status: 200 });
        expect(page.type).toContain("text/html");
        expect(page.body).toBe(PAGE);
      }
    });

    test("app.pwa.26: HEAD of a screen is the app's page, with no body, whether or not the browser says it navigates", async () => {
      for (const mode of ["navigate", "none"] as const) {
        const head = await ask("/day/2026-12-03", mode, { method: "HEAD", accept: "text/html" });
        expect({ mode, status: head.status }).toEqual({ mode, status: 200 });
        expect(head.type).toContain("text/html");
        expect(head.body).toBe("");
      }
    });

    test("app.pwa.26: with nothing said of navigating, a file or what does not take HTML is still 404, and so is HTML asked by a script", async () => {
      const asked = [
        ["/assets/index-gone.js", "none", "text/html"],
        ["/version.json", "none", "text/html"],
        ["/day/2026-12-03", "none", "*/*"],
        ["/day/2026-12-03", "cors", "text/html"],
        ["/day/2026-12-03", "no-cors", "text/html"],
      ] as const;
      for (const [path, mode, accept] of asked) {
        const gone = await ask(path, mode, { accept });
        expect({ path, mode, accept, status: gone.status }).toEqual({
          path,
          mode,
          accept,
          status: 404,
        });
        expect(gone.body).not.toContain(PAGE);
      }
    });
  });
