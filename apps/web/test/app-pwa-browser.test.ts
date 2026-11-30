import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { launchBrowser } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

/**
 * The scenario of `app-pwa.test.ts` that needs a real Chrome. It is a file of its own, so that `bun run test` (every pull
 * request) leaves it out and `bun run test:e2e` (the nightly, a manual run, a change of the app's shell) runs it: the build
 * it opens is made here, in a folder of the temporary directory.
 */
const web = new URL("../", import.meta.url);
let dist = "";
let building: Promise<void> | undefined;
const BUILD_MS = 180_000;
const built = (): Promise<void> => {
  building ??= (async () => {
    dist = mkdtempSync(join(tmpdir(), "nabom-dist-"));
    const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
    execFileSync(vp, ["build", "--outDir", dist, "--emptyOutDir"], {
      cwd: fileURLToPath(web),
      stdio: "pipe",
      // the build that ships, not the one a test run would make (`NODE_ENV=test` turns on the worker's development logging)
      env: { ...process.env, NODE_ENV: "production" },
      timeout: BUILD_MS - 10_000,
    });
  })();
  return building;
};
afterAll(() => {
  if (dist !== "") rmSync(dist, { recursive: true, force: true });
});

describe("app.pwa.10: a real browser installs the build and opens it with no connection", () => {
  beforeAll(built, BUILD_MS);

  /** Waits for a condition of the page, as a person would wait for the screen: asked again until it holds. */
  // a real browser's clock, on purpose: the page changes in the browser's own time, and there is no event of it to await here; what is waited for is the condition, never a guessed time
  const until = async (condition: () => Promise<boolean>, what: string): Promise<void> => {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (await condition().catch(() => false)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`the page never showed: ${what}`);
  };

  test("app.pwa.10: the worker is registered and active, controls the next open, and with the server gone a new tab opens the app's frame", async () => {
    const server = await serveBuild(dist);
    const browser = await launchBrowser();
    let stopped = false;
    try {
      const first = await browser.newTab();
      await first.goto(`${server.origin}/`);
      // the first open registers the worker and it becomes active (`navigator.serviceWorker.ready` would wait for ever when none is registered: the registration is asked for instead)
      await until(
        () =>
          first.evaluate<boolean>(
            "navigator.serviceWorker.getRegistration().then((registration) => registration?.active != null && registration.scope === location.origin + '/')",
          ),
        "an active service worker",
      );
      // every file of the frame is kept before the connection goes
      await until(
        () =>
          first.evaluate<boolean>(
            "caches.keys().then((names) => Promise.all(names.map((name) => caches.open(name).then((cache) => cache.keys())))).then((lists) => lists.flat().some((request) => new URL(request.url).pathname === '/index.html'))",
          ),
        "the app's frame kept",
      );

      // the second open of the app is controlled by it
      await first.goto(`${server.origin}/`);
      await until(
        () => first.evaluate<boolean>("navigator.serviceWorker.controller !== null"),
        "a controller on the second open",
      );
      await first.close();

      // the server goes away: a tab opened now has no network, and the app's frame comes from the worker
      await server.stop();
      stopped = true;
      for (const path of ["/", "/calendar"]) {
        const offline = await browser.newTab();
        await offline.goto(`${server.origin}${path}`);
        await until(
          () => offline.evaluate<boolean>("navigator.serviceWorker.controller !== null"),
          `${path} with no network: controlled`,
        );
        await until(
          () =>
            offline.evaluate<boolean>(
              `document.title === ${JSON.stringify(m.common_app_name())} && (document.getElementById('root')?.childElementCount ?? 0) > 0`,
            ),
          `${path} with no network: the app drawn`,
        );
        await offline.close();
      }
    } finally {
      await browser.quit();
      if (!stopped) await server.stop();
    }
  }, 90_000);
});
