import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { launchBrowser } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

/**
 * The scenarios of `app-pwa.test.ts` (app.pwa.10 and app.pwa.15) that need a real Chrome. It is a file of its own, so that `bun run test` (every pull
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
const builtFile = (name: string): Buffer => readFileSync(join(dist, name));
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
              `document.title === ${JSON.stringify(m.common_app_name())} && document.querySelector('#root > :not([data-slot=boot-wait])') !== null`,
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

describe("app.pwa.38: the page's own file is answered with a redirect, as the deployed server does", () => {
  beforeAll(built, BUILD_MS);

  test("app.pwa.38: the page the worker kept from a redirect opens the app with the server gone, as an answer that was not redirected", async () => {
    let redirected = 0;
    const server = await serveBuild(dist, 0, (request) => {
      if (request.url?.split("?")[0] === "/index.html") redirected += 1;
      return false;
    });
    const browser = await launchBrowser();
    let stopped = false;
    // a real browser's clock, on purpose: what is waited for is the condition
    const until = async (condition: () => Promise<boolean>, what: string): Promise<void> => {
      const deadline = Date.now() + 15_000;
      while (Date.now() < deadline) {
        if (await condition().catch(() => false)) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`the page never showed: ${what}`);
    };
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/`);
      await until(
        () =>
          tab.evaluate<boolean>(
            "navigator.serviceWorker.getRegistration().then((registration) => registration?.active != null)",
          ),
        "an active service worker",
      );
      expect(redirected).toBe(1);
      await server.stop();
      stopped = true;
      // a browser refuses a redirected answer of a worker for a navigation: the app would not open
      await tab.goto(`${server.origin}/`);
      await until(
        () =>
          tab.evaluate<boolean>(
            "document.querySelector('#root > :not([data-slot=boot-wait])') !== null",
          ),
        "the app drawn with the server gone",
      );
      expect(
        await tab.evaluate(
          "fetch('/').then(async (page) => ({ redirected: page.redirected, status: page.status, page: (await page.text()).includes('id=\"root\"') }))",
        ),
      ).toEqual({ redirected: false, status: 200, page: true });
    } finally {
      await browser.quit();
      if (!stopped) await server.stop();
    }
  }, 60_000);
});

describe("app.pwa.15: the built app is drawn again from a newer build by itself", () => {
  beforeAll(built, BUILD_MS);

  test("app.pwa.15: the build's own worker is replaced by a newer one when the app is seen again, with nobody pressing anything", async () => {
    // the server's next build: the same app with a worker file that differs, which is what a new build's worker is to the browser
    let newer = false;
    const worker = (): string =>
      `${builtFile("sw.js").toString("utf8")}${newer ? "\n// a newer build\n" : ""}`;
    const server = await serveBuild(dist, 0, (request, response) => {
      if ((request.url ?? "").split("?")[0] !== "/sw.js") return false;
      response.writeHead(200, {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "no-cache",
      });
      response.end(worker());
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      // the app is in front of the person
      await tab.show();
      await tab.goto(`${server.origin}/`);
      const started = (): Promise<boolean> =>
        tab.evaluate<boolean>(
          "navigator.serviceWorker.getRegistration().then((registration) => registration?.active != null)",
        );
      // a real browser's clock, on purpose: the worker installs in the browser's own time, and what is waited for is the condition
      const until = async (condition: () => Promise<boolean>, what: string): Promise<void> => {
        const deadline = Date.now() + 30_000;
        while (Date.now() < deadline) {
          if (await condition().catch(() => false)) return;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw new Error(`the page never showed: ${what}`);
      };
      await until(started, "the first build's worker active");
      // the first install does not draw the page again
      const opened = await tab.evaluate<number>("performance.timeOrigin");
      newer = true;
      await tab.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
      await until(
        async () => (await tab.evaluate<number>("performance.timeOrigin")) !== opened,
        "the page drawn again",
      );
      // and the worker of the newer build is the one that is active, with none waiting
      await until(
        () =>
          tab.evaluate<boolean>(
            "navigator.serviceWorker.getRegistration().then((registration) => registration?.active != null && registration.waiting === null && registration.installing === null)",
          ),
        "the newer build's worker active",
      );
      expect(await tab.evaluate<string>("performance.getEntriesByType('navigation')[0].type")).toBe(
        "reload",
      );
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 120_000);
});

describe("the built page paints the paper before its style sheet comes, and draws nothing of the app without it", () => {
  beforeAll(built, BUILD_MS);

  /** What each frame of the page shows: whether the app's markup is in it, whether its sheet is on, the paper, the spinner of `index.html`. */
  const FRAMES = `(() => {
    const frames = (window.__frames = []);
    const look = () => {
      const root = document.getElementById("root");
      const link = document.querySelector("link[data-app-sheet]");
      const boot = document.querySelector("[data-slot=boot-wait]");
      frames.push({
        at: performance.now(),
        app: root !== null && [...root.children].some((child) => child.getAttribute("data-slot") !== "boot-wait"),
        sheet: link !== null && link.rel === "stylesheet" && link.sheet !== null,
        paper: getComputedStyle(document.documentElement).backgroundColor,
        waiting: boot !== null && Number(getComputedStyle(boot).opacity) > 0,
      });
      if (performance.now() < 8000) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  })();`;

  interface Frame {
    readonly at: number;
    readonly app: boolean;
    readonly sheet: boolean;
    readonly paper: string;
    readonly waiting: boolean;
  }

  test("with the style sheet 2 s late and the script at once: the paper and the spinner come first, and the app only with its sheet on (J-16 of the design review of #120)", async () => {
    // the style sheet is slow to come (a slow first visit); everything else comes at once
    const server = await serveBuild(dist, 0, (request, response) => {
      const path = (request.url ?? "").split("?")[0] ?? "";
      if (!path.endsWith(".css")) return false;
      // read now: the worker asks for the sheet too as it installs, and that answer may come due after the build's folder is gone
      const sheet = builtFile(path.slice(1));
      setTimeout(() => {
        response.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
        response.end(sheet);
      }, 2000);
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.media({ dark: false });
      await tab.beforeLoad(FRAMES);
      await tab.goto(`${server.origin}/`);
      // a real browser's clock, on purpose: the sheet comes in the browser's own time
      await new Promise((resolve) => setTimeout(resolve, 4500));
      const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__frames");
      const sheetOn = frames.find((frame) => frame.sheet)?.at ?? Infinity;
      // the first frame is painted long before the sheet, and it is the paper (`--background`), not the browser's white
      expect(frames[0]?.at ?? Infinity).toBeLessThan(sheetOn - 1000);
      expect(frames[0]?.paper).toBe("oklch(0.985 0.004 80)");
      // the spinner of a long wait is seen before the sheet
      expect(frames.find((frame) => frame.waiting)?.at ?? Infinity).toBeLessThan(sheetOn);
      // the app is drawn, and never in a frame without its sheet
      expect(frames.some((frame) => frame.app)).toBe(true);
      expect(frames.filter((frame) => frame.app && !frame.sheet)).toEqual([]);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);
});
