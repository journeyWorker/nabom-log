/**
 * The app brings itself up to date, in a real browser (D82): an app on the device is of one build, the server then
 * has a newer one, and with no one doing anything the app is drawn again from the newer build: when it is seen again,
 * not while a person is writing in a field (then when the field is left), and at once when the server turns the old build
 * away. The page runs the app's own registration (`support/update-probe.ts`); the builds are two workers of the same
 * scope that say which they are, served by a stand-in of the server whose worker file is changed between the checks.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { launchBrowser, type Tab } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

const web = new URL("../", import.meta.url);
let dir = "";
let probe = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "nabom-update-"));
  // the app's own modules for the browser, as the build is made: the registration is of the build only
  execFileSync(
    "bun",
    [
      "build",
      "test/support/update-probe.ts",
      "--outfile",
      join(dir, "probe.js"),
      "--target=browser",
      "--format=iife",
      "--define",
      "import.meta.env.PROD=true",
    ],
    { cwd: fileURLToPath(web), stdio: "pipe" },
  );
  probe = readFileSync(join(dir, "probe.js"), "utf8");
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>app</title>");
}, 120_000);
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true });
});

const PAGE = `<!doctype html><meta charset="utf-8"><title>app</title><input id="field" aria-label="field"><button id="button">b</button><script src="/probe.js"></script>`;

/** A build's worker: it says which build it is and takes over only when told (as the build's own worker does). */
const workerOf = (build: string): string => `
self.addEventListener("install", () => {});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "WHICH") event.ports[0].postMessage(${JSON.stringify(build)});
});
`;

// a real browser's clock, on purpose: the page changes in the browser's own time, and there is no event of it to await here; what is waited for is the condition, never a guessed time
const until = async (condition: () => Promise<boolean>, what: string): Promise<void> => {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await condition().catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`the page never showed: ${what}`);
};

/** The field is left, as a person's tap elsewhere does it (the machine's window has no focus of its own, so the browser does not say `focusout` for a `blur()`: it is said here). */
const leaveField = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    "(() => { const field = document.getElementById('field'); field.blur(); field.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); })()",
  );

/** The device with build `1` of the app installed and open, and the server's builds that follow it. */
const withApp = async (
  run: (app: {
    readonly tab: Tab;
    readonly publish: (build: string) => void;
    readonly active: () => Promise<string>;
    readonly loads: () => Promise<number>;
    readonly seen: () => Promise<void>;
  }) => Promise<void>,
): Promise<void> => {
  let build = "build-1";
  const server = await serveBuild(dir, 0, (request, response) => {
    const path = (request.url ?? "/").split("?")[0];
    const send = (type: string, body: string): true => {
      response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
      response.end(body);
      return true;
    };
    if (path === "/probe.js") return send("text/javascript; charset=utf-8", probe);
    if (path === "/sw.js") return send("text/javascript; charset=utf-8", workerOf(build));
    if (path === "/" || path === "/app") return send("text/html; charset=utf-8", PAGE);
    return false;
  });
  const browser = await launchBrowser();
  try {
    const tab = await browser.newTab();
    // the app is in front of the person: a page in a tab that is behind another is the app gone to the back
    await tab.show();
    await tab.goto(`${server.origin}/`);
    await until(() => tab.evaluate<boolean>("typeof probe === 'object'"), "the page's script");
    // the app is seen for the whole test: whether a window the machine hides is `visible` is the machine's, not what is asked here
    await tab.evaluate(
      "Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true })",
    );
    await tab.evaluate("probe.register()");
    const active = async (): Promise<string> =>
      (await tab.evaluate<{ active: string }>("probe.workers()")).active;
    await until(async () => (await active()) === "build-1", "the first build active");
    await run({
      tab,
      publish: (next) => {
        build = next;
      },
      active,
      loads: () => tab.evaluate<number>("probe.loads()"),
      // the app comes to the front again: the page hears it and looks for a new build
      seen: async () => {
        await tab.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
      },
    });
  } finally {
    await browser.quit();
    await server.stop();
  }
};

describe("app.pwa.12: the app is drawn again from a newer build by itself", () => {
  test("app.pwa.12: a newer build is found when the app is seen again, and the page is drawn again from it with nobody pressing anything", async () => {
    await withApp(async ({ tab, publish, active, loads, seen }) => {
      expect(await loads()).toBe(1);
      publish("build-2");
      await seen();
      await until(async () => (await loads()) === 2, "the page drawn again");
      await until(async () => (await active()) === "build-2", "the newer build active");
      // not again: nothing newer is there
      await seen();
      expect(await tab.evaluate<number>("probe.loads()")).toBe(2);
    });
  }, 120_000);

  test("app.pwa.13: while a person is writing in a field the newer build waits, and takes over when the field is left", async () => {
    await withApp(async ({ tab, publish, active, loads, seen }) => {
      // an app that has been opened before: its worker controls the page, so a newer worker waits for it
      await tab.evaluate("location.reload()");
      await until(
        () =>
          tab.evaluate<boolean>(
            "typeof probe === 'object' && navigator.serviceWorker.controller !== null",
          ),
        "the page controlled by the first build",
      );
      // the page opened again asks for its worker as the app does at every open
      await tab.evaluate("probe.register()");
      await tab.evaluate(
        "Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true })",
      );
      const drawn = await loads();
      await tab.evaluate("document.getElementById('field').focus()");
      publish("build-2");
      await seen();
      // the build is found and waits; the page is not drawn again under the person's hands
      await until(
        async () => (await tab.evaluate<{ waiting: boolean }>("probe.workers()")).waiting,
        "the newer build waiting",
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(await loads()).toBe(drawn);
      expect(await active()).toBe("build-1");
      // the field is left
      await leaveField(tab);
      await until(
        async () => (await loads()) === drawn + 1,
        "the page drawn again after the field was left",
      );
      await until(async () => (await active()) === "build-2", "the newer build active");
    });
  }, 120_000);

  test("app.pwa.13: a page no worker controls yet is drawn again from the newer build once the field is left, though the newer worker took over by itself", async () => {
    await withApp(async ({ tab, publish, active, loads, seen }) => {
      await tab.evaluate("document.getElementById('field').focus()");
      publish("build-2");
      await seen();
      // nothing waits for an uncontrolled page: the newer worker is active, and the page, in a person's hands, is as it was
      await until(async () => (await active()) === "build-2", "the newer worker active");
      expect(await loads()).toBe(1);
      await leaveField(tab);
      await until(
        async () => (await loads()) === 2,
        "the page drawn again after the field was left",
      );
    });
  }, 120_000);

  test("app.pwa.14: the server turning the build away as too old draws the app again from the newer build at once, with a field in hand", async () => {
    await withApp(async ({ tab, publish, active, loads }) => {
      await tab.evaluate("document.getElementById('field').focus()");
      publish("build-2");
      await tab.evaluate("probe.turnedAway()");
      await until(async () => (await loads()) === 2, "the page drawn again at once");
      await until(async () => (await active()) === "build-2", "the newer build active");
      // a build that is turned away again straight after is not drawn again in a loop
      publish("build-3");
      await tab.evaluate("probe.turnedAway()");
      await new Promise((resolve) => setTimeout(resolve, 800));
      expect(await tab.evaluate<number>("probe.loads()")).toBe(2);
    });
  }, 120_000);
});
