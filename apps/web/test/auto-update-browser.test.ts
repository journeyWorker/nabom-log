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
import { Duration } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { RELOAD_GAP, RELOADED_KEY } from "~/shared/pwa/boot-guard.ts";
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

/**
 * A build's worker: it tells the server that it is active (the test asks the server: asking the worker keeps it at work, and a
 * browser takes a waiting worker over when the active one has none) and takes over only when told (as the build's own worker does). A worker
 * that `itself` takes over does it as it installs: a browser may do that for a waiting worker whose page it does not
 * control, when it likes, and what is asked here is how the page is with a worker that did, so the test makes it so.
 * `install` is what its install does besides: nothing, fail, or go on without an end.
 */
type Install = "done" | "fails" | "goes on";
const INSTALL: Readonly<Record<Install, string>> = {
  done: "",
  fails:
    'event.waitUntil(caches.open("app-precache-v2").then((cache) => cache.put("/kept.js", new Response("kept"))).then(() => { throw new Error("a file is gone"); }));',
  "goes on": "event.waitUntil(new Promise(() => {}));",
};
const workerOf = (build: string, itself: boolean, install: Install): string => `
self.addEventListener("install", (event) => { ${itself ? "self.skipWaiting();" : ""}${INSTALL[install]} });
self.addEventListener("activate", (event) => event.waitUntil(fetch("/activated/" + ${JSON.stringify(build)})));
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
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
    readonly publish: (build: string, itself?: boolean, install?: Install) => void;
    /** The server fails for the worker's file, or answers it again. */
    readonly failing: (on: boolean) => void;
    readonly active: () => Promise<string>;
    readonly loads: () => Promise<number>;
    readonly seen: () => Promise<void>;
    /** Another window of the app on the device, in front of the person (the first is then at the back). */
    readonly another: () => Promise<Tab>;
  }) => Promise<void>,
): Promise<void> => {
  let build = "build-1";
  let itself = false;
  let install: Install = "done";
  let fails = false;
  let activated = "none";
  const server = await serveBuild(dir, 0, (request, response) => {
    const path = (request.url ?? "/").split("?")[0];
    const send = (type: string, body: string): true => {
      response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
      response.end(body);
      return true;
    };
    if (path?.startsWith("/activated/")) {
      activated = path.slice("/activated/".length);
      response.writeHead(204);
      response.end();
      return true;
    }
    if (path === "/signed-out") {
      // the sign-out's answer, as the deployed server gives it
      response.writeHead(204, { "Clear-Site-Data": '"storage"' }).end();
      return true;
    }
    if (path === "/probe.js") return send("text/javascript; charset=utf-8", probe);
    if (path === "/sw.js" && fails) {
      response.writeHead(503).end();
      return true;
    }
    if (path === "/sw.js")
      return send("text/javascript; charset=utf-8", workerOf(build, itself, install));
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
    const active = async (): Promise<string> => activated;
    await until(async () => (await active()) === "build-1", "the first build active");
    await run({
      tab,
      publish: (next, takesOverItself = false, installs = "done") => {
        build = next;
        itself = takesOverItself;
        install = installs;
      },
      failing: (on) => {
        fails = on;
      },
      active,
      loads: () => tab.evaluate<number>("probe.loads()"),
      // the app comes to the front again: the page hears it and looks for a new build
      seen: async () => {
        await tab.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
      },
      another: async () => {
        const window = await browser.newTab();
        await window.show();
        await window.goto(`${server.origin}/`);
        await until(
          () => window.evaluate<boolean>("typeof probe === 'object'"),
          "the other window's script",
        );
        await window.evaluate("probe.register()");
        return window;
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

  test("app.pwa.12: a build published just after the page was drawn again for the one before it waits until 30 seconds are over, and is taken then", async () => {
    await withApp(async ({ tab, publish, active, loads, seen }) => {
      publish("build-2");
      await seen();
      await until(async () => (await loads()) === 2, "the page drawn again");
      await until(async () => (await active()) === "build-2", "the newer build active");

      // the 30 seconds are counted from here, however long the browser took so far
      await tab.evaluate(`sessionStorage.setItem("${RELOADED_KEY}", String(Date.now()))`);
      // the page of build 2 asks for its worker as the app does at every open, and finds the one after it
      publish("build-3");
      await tab.evaluate("probe.register()");
      await until(
        async () => (await tab.evaluate<{ waiting: boolean }>("probe.workers()")).waiting,
        "the build after it waiting",
      );
      await aWhile();
      expect([await loads(), await active()]).toEqual([2, "build-2"]);

      // the 30 seconds are over (the moment the page keeps is put back by as much), and the app is seen again
      await tab.evaluate(
        `sessionStorage.setItem("${RELOADED_KEY}", String(Date.now() - ${Duration.toMillis(RELOAD_GAP)}))`,
      );
      await seen();
      await until(async () => (await active()) === "build-3", "the build after it active");
      await until(async () => (await loads()) === 3, "the page drawn again from it");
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

  // a page no worker controls yet (the first open after an install): the newer worker may take over by itself, or wait; the page is
  // drawn again from it once the field is left, either way
  for (const itself of [true, false]) {
    test(`app.pwa.13: a page no worker controls yet is drawn again from the newer build once the field is left, ${itself ? "the newer worker having taken over by itself" : "the newer worker taking over when told"}`, async () => {
      await withApp(async ({ tab, publish, active, loads, seen }) => {
        await tab.evaluate("document.getElementById('field').focus()");
        publish("build-2", itself);
        await seen();
        const found = async (): Promise<boolean> =>
          (await tab.evaluate<{ waiting: boolean }>("probe.workers()")).waiting ||
          (await active()) === "build-2";
        if (itself)
          await until(async () => (await active()) === "build-2", "the newer worker active");
        else await until(found, "the newer build found");
        // the person is writing: the page is as it was
        await new Promise((resolve) => setTimeout(resolve, 500));
        expect(await loads()).toBe(1);
        await leaveField(tab);
        await until(
          async () => (await loads()) === 2,
          "the page drawn again after the field was left",
        );
        await until(async () => (await active()) === "build-2", "the newer worker active");
      });
    }, 120_000);
  }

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

describe("app.pwa.16: a window that heard nothing of the update is drawn again from the newer build", () => {
  test("app.pwa.16: a chunk of the page's own build that is gone draws the page again from the newer build at once, once and not in a loop", async () => {
    await withApp(async ({ tab, publish, active, loads }) => {
      // the person is writing: a page that cannot load what it needs is not kept for that
      await tab.evaluate("document.getElementById('field').focus()");
      publish("build-2");
      const prevented = await tab.evaluate<boolean>(
        "(() => { const event = new Event('vite:preloadError', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; })()",
      );
      expect(prevented).toBe(true);
      await until(async () => (await loads()) === 2, "the page drawn again");
      await until(async () => (await active()) === "build-2", "the newer build active");
      // the page drawn again meets the same at once: it is not drawn again in a loop
      await tab.evaluate(
        "window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))",
      );
      await new Promise((resolve) => setTimeout(resolve, 800));
      expect(await loads()).toBe(2);
    });
  }, 120_000);

  test("app.pwa.17: after a sign-out has cleared the worker, the page keeps the worker it asks for next up to date", async () => {
    await withApp(async ({ tab, publish, active, loads, seen }) => {
      // the sign-out: the browser forgets the worker, and the page asks for a worker again (`auth/device.ts`)
      await tab.evaluate(
        "navigator.serviceWorker.getRegistration().then((registration) => registration.unregister())",
      );
      await tab.evaluate("probe.register()");
      await until(
        () =>
          tab.evaluate<boolean>(
            "navigator.serviceWorker.getRegistration().then((registration) => registration?.active?.state === 'activated')",
          ),
        "the worker asked for again, active",
      );
      publish("build-2");
      await seen();
      await until(async () => (await loads()) === 2, "the page drawn again from the newer build");
      await until(async () => (await active()) === "build-2", "the newer build active");
    });
  }, 120_000);

  test("app.pwa.18: the worker of a page changes under it because another window took the newer build over: the page is drawn again once the field is left", async () => {
    await withApp(async ({ tab, publish, active, loads, another }) => {
      // an app that has been opened before: its worker controls the page
      await tab.evaluate("location.reload()");
      await until(
        () =>
          tab.evaluate<boolean>(
            "typeof probe === 'object' && navigator.serviceWorker.controller !== null",
          ),
        "the page controlled by the first build",
      );
      await tab.evaluate("probe.register()");
      await tab.evaluate(
        "Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true })",
      );
      const drawn = await loads();
      await tab.evaluate("document.getElementById('field').focus()");
      publish("build-2");
      // the other window, in front, finds the newer build and takes it over; this page is under a finger of the person
      const front = await another();
      await front.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
      await until(
        async () => (await front.evaluate<number>("probe.loads()")) === 2,
        "the other window drawn again",
      );
      await until(async () => (await active()) === "build-2", "the newer build active");
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(await loads()).toBe(drawn);
      await leaveField(tab);
      await until(
        async () => (await loads()) === drawn + 1,
        "the page drawn again after the field was left",
      );
    });
  }, 120_000);
});

type Told = ReadonlyArray<Readonly<Record<string, unknown>>>;
const toldBy = (tab: Tab): Promise<Told> => tab.evaluate<Told>("probe.told()");
const INSTALLING =
  "navigator.serviceWorker.getRegistration().then((registration) => registration?.installing != null)";
/** Nothing says that nothing more is told: the browser's own time is given to it. */
const aWhile = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1500));

describe("app.pwa.35: an update that does not come about is told", () => {
  test("app.pwa.35: a newer build that cannot be looked for is told once however often it is looked for, and not with no connection", async () => {
    await withApp(async ({ tab, failing, seen }) => {
      failing(true);
      await tab.offline(true);
      await seen();
      await aWhile();
      expect(await toldBy(tab)).toEqual([]);

      await tab.offline(false);
      await seen();
      await until(async () => (await toldBy(tab)).length > 0, "the failure told");
      await seen();
      await aWhile();
      expect(await toldBy(tab)).toEqual([
        {
          event: "App Update Failed",
          failure_stage: "check",
          error_name: "TypeError",
          kept_file_count: 0,
        },
      ]);
    });
  }, 120_000);

  test("app.pwa.36: a newer build whose install fails is told once with what the device kept, the app goes on, and a build after it is taken", async () => {
    await withApp(async ({ tab, publish, active, loads, seen }) => {
      publish("build-2", false, "fails");
      await seen();
      await until(async () => (await toldBy(tab)).length > 0, "the failure told");
      await seen();
      await aWhile();
      expect(await toldBy(tab)).toEqual([
        {
          event: "App Update Failed",
          failure_stage: "install",
          error_name: "WorkerGivenUp",
          kept_file_count: 1,
        },
      ]);
      expect([await loads(), await active()]).toEqual([1, "build-1"]);

      publish("build-3");
      await seen();
      await until(async () => (await active()) === "build-3", "the build after it active");
    });
  }, 120_000);

  test("app.pwa.36: a sign-out that clears the worker while a newer build installs is no failure", async () => {
    await withApp(async ({ tab, publish, active, seen }) => {
      publish("build-2", false, "goes on");
      await seen();
      await until(() => tab.evaluate<boolean>(INSTALLING), "the newer build installing");
      publish("build-3");
      await tab.evaluate("fetch('/signed-out', { method: 'POST' }).then(() => probe.register())");
      await until(async () => (await active()) === "build-3", "the worker asked for again, active");
      await aWhile();
      expect(await toldBy(tab)).toEqual([]);
    });
  }, 120_000);

  test("app.pwa.36: a sign-out that clears the worker while it installs for the first time is no failure, and a first install that fails is one", async () => {
    await withApp(async ({ tab, publish, active }) => {
      const signOut = (): Promise<unknown> =>
        tab.evaluate("fetch('/signed-out', { method: 'POST' }).then(() => probe.register())");
      // the worker asked for again after a sign-out installs as the first one does, and another sign-out cuts it
      publish("build-2", false, "goes on");
      await signOut();
      await until(() => tab.evaluate<boolean>(INSTALLING), "the first install going on");
      publish("build-3");
      await signOut();
      await until(async () => (await active()) === "build-3", "the worker asked for again, active");
      await aWhile();
      expect(await toldBy(tab)).toEqual([]);

      publish("build-4", false, "fails");
      await signOut();
      await until(async () => (await toldBy(tab)).length > 0, "the failed first install told");
      expect(await toldBy(tab)).toMatchObject([
        { event: "App Update Failed", failure_stage: "install", error_name: "WorkerGivenUp" },
      ]);
    });
  }, 120_000);

  test("app.pwa.37: the app going to the back while a newer build installs is told once, at once and with the files counted before", async () => {
    await withApp(async ({ tab, publish, seen }) => {
      /** How many events were told by the time the page had heard it. */
      const goesTo = (state: "hidden" | "visible"): Promise<number> =>
        tab.evaluate<number>(
          `Object.defineProperty(document, "visibilityState", { get: () => "${state}", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); probe.told().length`,
        );
      // nothing installs: going to the back is not told
      await goesTo("hidden");
      await goesTo("visible");
      publish("build-2", false, "goes on");
      await seen();
      await until(() => tab.evaluate<boolean>(INSTALLING), "the newer build installing");
      await aWhile();
      // the phone stops the page as it goes to the back: the cache does not answer any more
      await tab.evaluate("void (caches.keys = () => new Promise(() => {}))");
      expect(await goesTo("hidden")).toBe(1);
      await goesTo("visible");
      await goesTo("hidden");
      await aWhile();
      expect(await toldBy(tab)).toEqual([
        {
          event: "App Update Interrupted",
          install_ms: expect.any(Number),
          kept_file_count: 0,
        },
      ]);
    });
  }, 120_000);

  test("app.pwa.37: an install the browser began by itself, before the page asked for its worker, is told too, and a sign-out that ends what the page asked is no failure", async () => {
    await withApp(async ({ tab, publish, active }) => {
      await tab.evaluate("location.reload()");
      await until(
        () => tab.evaluate<boolean>("typeof probe === 'object' && probe.loads() === 2"),
        "the page opened again",
      );
      publish("build-2", false, "goes on");
      await tab.evaluate(
        "navigator.serviceWorker.getRegistration().then((registration) => void registration.update())",
      );
      await until(() => tab.evaluate<boolean>(INSTALLING), "the newer build installing");
      await tab.evaluate("probe.register()");
      await aWhile();
      await tab.evaluate(
        "Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))",
      );
      expect(await toldBy(tab)).toMatchObject([{ event: "App Update Interrupted" }]);

      publish("build-3");
      await tab.evaluate("fetch('/signed-out', { method: 'POST' }).then(() => probe.register())");
      await until(async () => (await active()) === "build-3", "the worker asked for again, active");
      await aWhile();
      expect(await toldBy(tab)).toHaveLength(1);
    });
  }, 120_000);
});
