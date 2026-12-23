/**
 * What the deployed Worker answers for a path that is not one of its server's (QA 2026.12.03-9 P1-1): what `cf build` makes
 * of the Worker, run on this machine (its routing of static assets, `runWorkerFirst`, the entry), over a web build of two
 * files. A file the build does not have is `404`, whoever asks for it: a service worker
 * filling its cache with a script that is gone must fail, not keep the app's page under the script's name. The app's
 * page is what a navigation to one of its screens gets, and the server's paths are the server's, navigation or not.
 */
import { request } from "node:http";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { ROOT } from "../../../tools/lib/run.ts";
import { TEST_OPERATORS, TEST_SECRET } from "../../../tools/test-support/api.ts";
import { workerTree } from "../../../tools/test-support/worker-tree.ts";

const PAGE = "<!doctype html><title>나봄로그</title>";

/** The secrets the app reads as it starts (`cf` sets them on the deployed Workers). */
const SECRETS = `BETTER_AUTH_SECRET=${TEST_SECRET}
GOOGLE_CLIENT_ID=test-client
GOOGLE_CLIENT_SECRET=test-client-secret
OPERATOR_EMAILS=${TEST_OPERATORS}
`;

/**
 * How a browser asks: a page opened by its address (`navigate`), a script a page or a service worker loads, a `fetch`;
 * `none`: a browser that says nothing of it (an address with no HTTPS, an old in-app web view), which says what it takes.
 */
type Mode = "navigate" | "no-cors" | "cors" | "none";

// the production Worker alone: the dev Worker serves the same routing (`worker` of cloudflare.config.ts, `withAppPage`),
// and a second `cf build` and server would be of the same answers
describe("the production Worker: the build's files, the app's page and the server's paths", () => {
  const tree = workerTree();
  let server: PreviewServer | undefined;
  let origin = "";
  beforeAll(async () => {
    const web = tree.web.prod;
    mkdirSync(join(web, "assets"));
    writeFileSync(join(web, "index.html"), PAGE);
    writeFileSync(join(web, "assets", "index-a1b2.js"), "export {};");
    for (const name of ["sw.js", "manifest.webmanifest"]) writeFileSync(join(web, name), "");
    // as the web build does: what is in its `public` folder stands at the root of the build
    copyFileSync(join(ROOT, "apps/web/public/_headers"), join(web, "_headers"));
    writeFileSync(join(tree.api, ".dev.vars"), SECRETS);
    tree.build("prod");
    server = await preview({
      root: tree.api,
      logLevel: "silent",
      preview: { host: "127.0.0.1", port: 0 },
    });
    const address = server.httpServer.address();
    if (address === null || typeof address === "string") throw new Error("the Worker has no port");
    origin = `http://127.0.0.1:${address.port}`;
  }, 120_000);
  afterAll(async () => {
    await server?.close();
    tree.remove();
  });

  /* `fetch` sets `Sec-Fetch-Mode` itself (`cors`), as a browser does for a script's `fetch`: the browser's other requests are written out as it sends them */
  const ask = async (
    path: string,
    mode: Mode,
    { method = "GET", accept = mode === "navigate" ? "text/html" : "*/*" } = {},
  ) => {
    const url = new URL(path, origin).href;
    return new Promise<{ status: number; type: string; cache: string; body: string }>(
      (done, fail) => {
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
                cache: response.headers["cache-control"] ?? "",
                body,
              }),
            );
          },
        );
        asked.on("error", fail);
        asked.end();
      },
    );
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

  test("a file whose name holds its hash is kept for good, and is never asked for again", async () => {
    const script = await ask("/assets/index-a1b2.js", "no-cors");
    expect(script.cache).toBe("public, max-age=31536000, immutable");
  });

  test("nothing else is kept for good: not the answer for a file that is gone, nor the page, the service worker and the manifest, whose names stay", async () => {
    const asked = [
      ["/assets/index-gone.js", "no-cors", 404],
      ["/assets/index-gone.js", "cors", 404],
      ["/assets/index-gone.js", "none", 404],
      // an address typed: the app's page, in the place of a file that is not there
      ["/assets/index-gone.js", "navigate", 200],
      ["/", "navigate", 200],
      ["/day/2026-12-03", "navigate", 200],
      ["/sw.js", "no-cors", 200],
      ["/manifest.webmanifest", "cors", 200],
    ] as const;
    for (const [path, mode, status] of asked) {
      const answer = await ask(path, mode);
      expect({ path, mode, status: answer.status }).toEqual({ path, mode, status });
      expect({ path, mode, cache: answer.cache }).not.toMatchObject({
        cache: expect.stringMatching(/immutable|max-age=[1-9]/) as string,
      });
    }
    // the rules themselves are read as the Worker is deployed, and not served
    expect((await ask("/_headers", "cors")).status).toBe(404);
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
