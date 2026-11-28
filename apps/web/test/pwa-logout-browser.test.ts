/**
 * Signing out takes everything of the person off the device and leaves the app's own files: in a real browser, with the
 * server's sign-out answering as the server's does (`Clear-Site-Data: "cache", "storage"`, which takes the service worker
 * and its files too), the app asks for its worker again as the sign-out is answered, so the files are kept while the next
 * person signs in. The build is the one that ships; the page runs the app's own `startLogout` and `registerServiceWorker`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { launchBrowser } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

const web = new URL("../", import.meta.url);
const BUILD_MS = 240_000;
let dist = "";
let probe = "";

beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), "nabom-logout-"));
  const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
  execFileSync(vp, ["build", "--outDir", join(dist, "site"), "--emptyOutDir"], {
    cwd: fileURLToPath(web),
    stdio: "pipe",
    // the build that ships (the registration is made by the build only)
    env: { ...process.env, NODE_ENV: "production" },
    timeout: BUILD_MS - 30_000,
  });
  // the app's own modules, for the browser, as the build is made: the registration is of the build only
  execFileSync(
    "bun",
    [
      "build",
      "test/support/logout-probe.ts",
      "--outfile",
      join(dist, "probe.js"),
      "--target=browser",
      "--format=iife",
      "--define",
      "import.meta.env.PROD=true",
    ],
    { cwd: fileURLToPath(web), stdio: "pipe" },
  );
  probe = readFileSync(join(dist, "probe.js"), "utf8");
}, BUILD_MS);

afterAll(() => {
  if (dist !== "") rmSync(dist, { recursive: true, force: true });
});

const PAGE = `<!doctype html><meta charset="utf-8"><title>logout</title><script src="/probe.js"></script>`;

/** Waits for a condition of the page, asked again until it holds (the browser's own time: there is no event of a worker being kept to await here). */
const until = async (condition: () => Promise<boolean>, what: string): Promise<void> => {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await condition().catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`the page never showed: ${what}`);
};

describe("app.pwa.11: signing out leaves the app's own files and its worker", () => {
  test("app.pwa.11: the sign-out's answer clears the worker and its files, and the app has its worker again, with its files, before the next person has signed in", async () => {
    const server = await serveBuild(join(dist, "site"), 0, (request, response) => {
      const path = (request.url ?? "/").split("?")[0];
      if (path === "/probe.js") {
        response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
        response.end(probe);
        return true;
      }
      if (path === "/probe") {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(PAGE);
        return true;
      }
      if (path === "/api/auth/sign-out" && request.method === "POST") {
        // what the server's sign-out answers with (`apps/api/src/app-layer.ts`)
        response.writeHead(200, {
          "Content-Type": "application/json",
          "Clear-Site-Data": '"cache", "storage"',
        });
        response.end("{}");
        return true;
      }
      return false;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/probe`);
      await until(() => tab.evaluate<boolean>("typeof probe === 'object'"), "the page's script");
      await tab.evaluate("probe.register()");
      const kept = (): Promise<boolean> =>
        tab.evaluate<boolean>(
          "Promise.all([navigator.serviceWorker.getRegistration(), caches.keys().then((names) => Promise.all(names.map((name) => caches.open(name).then((cache) => cache.keys()))))]).then(([registration, lists]) => registration?.active != null && lists.flat().some((request) => new URL(request.url).pathname === '/index.html'))",
        );
      await until(kept, "the worker active and the app's frame kept");

      // signing out: the server says so and tells the browser to clear what it kept
      expect(await tab.evaluate<string>("probe.signOut()")).toBe("done");

      // the worker is asked for again as the answer comes, and keeps the files again: no reload and no sign-in is needed
      await until(kept, "the worker active again with the app's frame kept");
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 120_000);
});
