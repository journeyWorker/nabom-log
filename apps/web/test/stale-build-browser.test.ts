import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { launchBrowser, type Tab } from "./support/browser.ts";
import { emptyAccount, serveBuild } from "./support/static-server.ts";

/**
 * The page of an older build opened after a deploy (C-26 of the design review of 2026.12.02-7, round 3): the page names
 * files the server does not have any more, which the server answers with `404` as the deployed one does (D133), so the
 * app's first script does not run. The page is read again once, and the newer build opens; when the newer page cannot be
 * had either, the page says it could not open and offers `다시 시도`, and is not read again by itself.
 *
 * And a device whose service worker keeps the app's page under a script's name (QA 2026.12.03-9 P1-1): a worker of a
 * build whose file is gone is not installed (app.pwa.20), and on a device that already holds one, `다시 시도` lets go of
 * the worker and the app's files and the app opens anew, with what the person wrote on the device kept (app.pwa.21).
 * A real Chrome over the build, made here in a folder of the temporary directory.
 */
const web = new URL("../", import.meta.url);
let dist = "";
const BUILD_MS = 180_000;
beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), "nabom-dist-"));
  const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
  execFileSync(vp, ["build", "--outDir", dist, "--emptyOutDir"], {
    cwd: fileURLToPath(web),
    stdio: "pipe",
    env: { ...process.env, NODE_ENV: "production" },
    timeout: BUILD_MS - 10_000,
  });
}, BUILD_MS);
afterAll(() => {
  if (dist !== "") rmSync(dist, { recursive: true, force: true });
});

/** The page of the build before: the same page, its files under names this build does not have. */
const olderPage = (): string =>
  readFileSync(join(dist, "index.html"), "utf8").replaceAll("/assets/", "/assets/gone-");

/**
 * A server of the newer build whose page is the older one for the first `older` times the page is opened (a navigation:
 * the worker's own copy of the page is the newer one); it counts the opens.
 */
const serveAfterDeploy = async (older: number) => {
  let asked = 0;
  const server = await serveBuild(dist, 0, (request, response) => {
    if (request.headers["sec-fetch-mode"] !== "navigate") return false;
    asked += 1;
    // as the deployed server answers the page: `text/html` with no charset, so the page's own `<meta charset>` says it
    response.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-cache" });
    response.end(asked <= older ? olderPage() : readFileSync(join(dist, "index.html")));
    return true;
  });
  return { server, asked: () => asked };
};

/** A real browser's clock, on purpose: the page is read again in the browser's own time; what is waited for is the condition. */
const until = async (tab: Tab, condition: string, what: string): Promise<void> => {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await tab.evaluate<boolean>(condition).catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`the page never showed: ${what}`);
};

const SAYS_FAILED = `document.body.textContent.includes(${JSON.stringify(m.errors_boot_title())}) && document.body.textContent.includes(${JSON.stringify(m.errors_boot_detail())}) && [...document.querySelectorAll("button")].some((button) => button.textContent.trim() === ${JSON.stringify(m.common_retry())})`;
const APP_DRAWN = `document.querySelector("#root > :not([data-slot=boot-wait])") !== null && !(${SAYS_FAILED})`;

describe("app.pwa.19: the page of an older build after a deploy", () => {
  test("app.pwa.19: the build's page says its charset in its first 1024 bytes, and its guard stands before its first script", () => {
    // a browser looks for the charset in the first 1024 bytes only (HTML §4.2.5.5); the server's header has none (review arch-036-01)
    const page = readFileSync(join(dist, "index.html"));
    const charset = page.indexOf('<meta charset="UTF-8"');
    expect(charset).toBeGreaterThanOrEqual(0);
    expect(charset).toBeLessThan(1024 - '<meta charset="UTF-8" />'.length);
    const text = page.toString("utf8");
    expect(text.indexOf("bootGuard")).toBeGreaterThan(-1);
    expect(text.indexOf("bootGuard")).toBeLessThan(text.indexOf('<script type="module"'));
  });

  test("app.pwa.19: the page whose first files are gone is read again once and the newer build opens", async () => {
    const { server, asked } = await serveAfterDeploy(1);
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/`);
      await until(tab, APP_DRAWN, "the newer build drawn");
      expect(asked()).toBe(2);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);

  test("app.pwa.19: when the page read again is still the older one, it says it could not load and offers 다시 시도, and is not read again by itself", async () => {
    const { server, asked } = await serveAfterDeploy(Number.POSITIVE_INFINITY);
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/`);
      await until(tab, SAYS_FAILED, "못 불러왔어요 and 다시 시도");
      const shown = asked();
      expect(shown).toBe(2);
      // the page stays as it is: no event says a reload did not come, so the browser's own time is given to it (three seconds)
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      expect(asked()).toBe(shown);
      // 다시 시도 reads the page again (the server still has only the older one): the same words, and once more only
      await tab.evaluate(
        `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(m.common_retry())}).click()`,
      );
      const deadline = Date.now() + 20_000;
      while (asked() === shown && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 100));
      await until(tab, SAYS_FAILED, "still the older page: the same words");
      expect(asked()).toBe(shown + 1);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);
});

describe("the app's style sheet cannot be had (A242-01 of the review of #120)", () => {
  /** Kept by the page across its reloads: a frame drew the app's markup while its sheet was not on. */
  const WATCH_UNSTYLED = `(() => {
    const look = () => {
      const root = document.getElementById("root");
      const link = document.querySelector("link[data-app-sheet]");
      const app = root !== null && [...root.children].some((child) => child.getAttribute("data-slot") !== "boot-wait");
      if (app && !(link !== null && link.rel === "stylesheet" && link.sheet !== null)) sessionStorage.setItem("test.unstyled", "1");
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  })();`;

  test("the page is read again once, then says it could not open with 다시 시도: never the app unstyled, never a spinner for ever", async () => {
    let opened = 0;
    const server = await serveBuild(dist, 0, (request, response) => {
      const path = (request.url ?? "").split("?")[0] ?? "";
      if (request.headers["sec-fetch-mode"] === "navigate") opened += 1;
      if (!path.endsWith(".css")) return false;
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end('{"ok":false}');
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.beforeLoad(WATCH_UNSTYLED);
      await tab.goto(`${server.origin}/`);
      await until(tab, SAYS_FAILED, "못 불러왔어요 and 다시 시도");
      expect(opened).toBe(2);
      // the card stands in place of the page: no spinner is left waiting behind it, and no frame drew the app
      expect(
        await tab.evaluate<boolean>(
          "document.querySelector('[data-slot=boot-wait], [data-slot=wait-mark], #root') === null",
        ),
      ).toBe(true);
      expect(
        await tab.evaluate<string | null>("sessionStorage.getItem('test.unstyled')"),
      ).toBeNull();
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);
});

/** The files the build's service worker keeps before it is installed (`self.__WB_MANIFEST` as `generateSW` writes it into `sw.js`). */
const precached = (): ReadonlyArray<string> =>
  [...readFileSync(join(dist, "sw.js"), "utf8").matchAll(/url:"([^"]+)"/g)].map(
    (found) => `/${found[1] ?? ""}`,
  );

/** The first script the build's page runs. */
const firstScript = (): string => {
  const found = /<script type="module" crossorigin src="([^"]+)"/.exec(
    readFileSync(join(dist, "index.html"), "utf8"),
  )?.[1];
  if (found === undefined) throw new Error("the build's page has no first script");
  return found;
};

/** What the browser keeps of the app's files: for each script, the type its kept answer says. */
const KEPT_SCRIPTS = `caches.keys().then((names) => Promise.all(names.map((name) => caches.open(name).then(async (cache) => Promise.all((await cache.keys()).filter((asked) => new URL(asked.url).pathname.endsWith(".js")).map(async (asked) => [new URL(asked.url).pathname, (await cache.match(asked)).headers.get("content-type") ?? ""])))))).then((lists) => lists.flat())`;

describe("app.pwa.20: a worker of a build whose file is gone is not installed", () => {
  test("app.pwa.20: the worker's cache is not filled with the app's page under the name of a script the server does not have", async () => {
    const page = readFileSync(join(dist, "index.html"), "utf8");
    /* a script the page does not load first (a later screen's): the page opens, and the worker asks for it as it installs */
    const gone = precached().find(
      (path) => path.startsWith("/assets/") && path.endsWith(".js") && !page.includes(path),
    );
    if (gone === undefined) throw new Error("the build has no later script");
    let goneAsked = 0;
    const server = await serveBuild(dist, 0, (request, response) => {
      if ((request.url ?? "").split("?")[0] !== gone) return false;
      goneAsked += 1;
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end('{"ok":false}');
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/`);
      await until(tab, APP_DRAWN, "the app drawn");
      // the worker is asked for once the page has loaded; its install asks for every file, and then it ends, one way or the other
      const deadline = Date.now() + 20_000;
      while (goneAsked === 0 && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 100));
      expect(goneAsked).toBeGreaterThan(0);
      await until(
        tab,
        "navigator.serviceWorker.getRegistration().then((registration) => registration === undefined || registration.installing === null)",
        "the worker's install ended",
      );
      expect(
        await tab.evaluate<boolean>(
          "navigator.serviceWorker.getRegistration().then((registration) => registration?.active != null)",
        ),
      ).toBe(false);
      const kept = await tab.evaluate<ReadonlyArray<readonly [string, string]>>(KEPT_SCRIPTS);
      expect(kept.filter(([, type]) => !type.includes("javascript"))).toEqual([]);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);
});

/** A file of the build the page does not name: it is asked for after the first load. */
const laterScript = (name: string): string => {
  const page = readFileSync(join(dist, "index.html"), "utf8");
  const found = precached().filter(
    (path) => path.startsWith(`/assets/${name}-`) && path.endsWith(".js") && !page.includes(path),
  );
  const [script] = found;
  if (script === undefined || found.length > 1)
    throw new Error(`the build should have one later script ${name}, not ${found.length}`);
  return script;
};

/** Resolves once the server has been asked what `asked` says. */
const untilAsked = async (asked: () => boolean): Promise<void> => {
  const deadline = Date.now() + 20_000;
  while (!asked() && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 100));
  expect(asked()).toBe(true);
};

/** Types `text` in the field `field` (an expression of the page), as React hears it. */
const typeIn = (tab: Tab, field: string, text: string): Promise<void> =>
  tab.evaluate(`(() => {
    const field = ${field};
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, ${JSON.stringify(text)});
    field.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);

describe("what the app loads ahead, after its first screen, is gone from the server", () => {
  /* the builds here have no worker (`/sw.js` is gone), so each file is asked of the server when the page wants it */
  test("the page the person looks at is not drawn again", async () => {
    const ahead = laterScript("expand");
    let asked = 0;
    const server = await serveBuild(dist, 0, (request, response) => {
      const path = (request.url ?? "").split("?")[0] ?? "";
      if (path !== "/sw.js" && path !== ahead) return false;
      if (path === ahead) asked += 1;
      response.writeHead(404).end();
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/login`);
      await until(tab, APP_DRAWN, "the app drawn");
      const shown = await tab.evaluate<number>("performance.timeOrigin");
      await untilAsked(() => asked > 0);
      expect(asked).toBe(1);
      // nothing to wait on says the page was left alone: the browser's own time is given to it (two seconds)
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      expect(await tab.evaluate<number>("performance.timeOrigin")).toBe(shown);
      expect(await tab.evaluate<boolean>(APP_DRAWN)).toBe(true);
      // a page drawn again before `shown` was read would have asked for it again
      expect(asked).toBe(1);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);

  test("a repeat written with no connection is kept and shown, and the page is not drawn again for the part it cannot have", async () => {
    const ahead = laterScript("expand");
    let asked = 0;
    const server = await serveBuild(dist, 0, (request, response) => {
      const path = (request.url ?? "").split("?")[0] ?? "";
      if (emptyAccount(request, response)) return true;
      if (path !== "/sw.js" && path !== ahead) return false;
      if (path === ahead) asked += 1;
      response.writeHead(404).end();
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.viewport(390, 844);
      await tab.goto(`${server.origin}/someday/write/event`);
      const title = "물 주기";
      const make = `[...document.querySelectorAll("button[type=submit][form]")].find((button) => button.textContent.trim() === ${JSON.stringify(m.someday_write_make())})`;
      const daily = `[...document.querySelectorAll("[role=radio]")].find((radio) => radio.textContent.trim() === ${JSON.stringify(m.someday_repeat_daily())})`;
      // today as the page's clock has it: the list shows the days from today on
      const today = todayOf(new Date(await tab.evaluate<number>("Date.now()")));
      const day = `document.querySelector('[data-form-scope] button[data-date="${today}"]')`;
      const listRead = `[...document.querySelectorAll("input")].some((input) => input.placeholder === ${JSON.stringify(m.someday_event_line())})`;
      await until(
        tab,
        `${make} !== undefined && ${daily} !== undefined && ${day} !== null && ${listRead}`,
        "the page to write an event, over the list",
      );
      await untilAsked(() => asked > 0);
      expect(asked).toBe(1);
      const shown = await tab.evaluate<number>("performance.timeOrigin");
      await typeIn(
        tab,
        'document.querySelector("[data-form-scope] input:not([type=radio])")',
        title,
      );
      await tab.evaluate(`${daily}.click(); ${day}.click()`);
      await until(
        tab,
        `${daily}.getAttribute("aria-checked") === "true" && !${make}.disabled && ${make}.getAttribute("aria-disabled") !== "true"`,
        "적기 that can be pressed, for a repeat of every day",
      );
      await tab.offline(true);
      await tab.evaluate(`${make}.click()`);
      // the page is left for the list, which asks for the days of the repeat and cannot have them
      await until(
        tab,
        `location.pathname === "/someday" && document.body.textContent.includes(${JSON.stringify(title)})`,
        "the list with the repeat on it",
      );
      // as above: nothing says the page was left alone, so the browser's own time is given to it
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      expect(await tab.evaluate<number>("performance.timeOrigin")).toBe(shown);
      expect(await tab.evaluate<boolean>(APP_DRAWN)).toBe(true);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);

  test("a screen the person opens in the meantime, whose own file is gone, draws the page again from the newer build, once what they wrote is on the device", async () => {
    const ahead = laterScript("expand");
    const screen = laterScript("login.denied");
    let held = false;
    let gone = 0;
    let deployed = false;
    const server = await serveBuild(dist, 0, (request, response) => {
      const path = (request.url ?? "").split("?")[0] ?? "";
      if (emptyAccount(request, response)) return true;
      // the load ahead is on its way for as long as the test runs
      if (path === ahead) {
        held = true;
        return true;
      }
      if (path !== "/sw.js" && (path !== screen || deployed)) return false;
      if (path === screen) gone += 1;
      response.writeHead(404).end();
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.viewport(390, 844);
      await tab.goto(`${server.origin}/someday`);
      const line = `[...document.querySelectorAll("input")].find((input) => input.placeholder === ${JSON.stringify(m.someday_event_line())})`;
      /* the person's store as the app names it (`storeNameOf`), read past the app */
      const isKept = (text: string): string => `new Promise((done) => {
        const open = indexedDB.open("nabom:usr_g1");
        open.onsuccess = () => {
          const rows = open.result.transaction("drafts").objectStore("drafts").getAll();
          rows.onsuccess = () => {
            open.result.close();
            done(rows.result.some((row) => row.text.includes(${JSON.stringify(text)})));
          };
        };
      })`;
      await until(tab, `${line} !== undefined`, "the line to write on");
      await typeIn(tab, line, "산책");
      await until(tab, isKept("산책"), "the words on the device");
      await untilAsked(() => held);

      // the device is slow: another write holds the drafts until `letGo`, so the words typed now are not kept yet
      await tab.evaluate(`new Promise((holds) => {
        const open = indexedDB.open("nabom:usr_g1");
        open.onsuccess = () => {
          const drafts = open.result.transaction("drafts", "readwrite").objectStore("drafts");
          const stay = () => {
            if (window.letGo === true) return;
            drafts.count().onsuccess = () => {
              holds(true);
              stay();
            };
          };
          stay();
        };
      })`);
      await typeIn(tab, line, "산책 가기");
      const shown = await tab.evaluate<number>("performance.timeOrigin");
      await tab.evaluate(
        "history.pushState(null, '', '/login/denied'); window.dispatchEvent(new PopStateEvent('popstate'))",
      );
      await untilAsked(() => gone > 0);
      // as above: the browser's own time is given to a page that would be drawn again too early
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      expect(await tab.evaluate<number>("performance.timeOrigin")).toBe(shown);

      deployed = true;
      await tab.evaluate("window.letGo = true");
      await until(tab, `performance.timeOrigin !== ${shown}`, "the page drawn again");
      await until(
        tab,
        `document.body.textContent.includes(${JSON.stringify(m.auth_denied_title())})`,
        "the screen the person opened",
      );
      expect(await tab.evaluate<boolean>(isKept("산책 가기"))).toBe(true);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);
});

const RETRY = `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(m.common_retry())})`;
const WORKER_KEEPS_FIRST_SCRIPT = (script: string): string =>
  `navigator.serviceWorker.getRegistration().then((registration) => registration?.active != null).then((active) => active && ${KEPT_SCRIPTS}.then((kept) => kept.some(([path]) => path === ${JSON.stringify(script)})))`;

/**
 * The device of QA 2026.12.03-9: the app opened once (a worker active with the app's files), something the person wrote
 * on the device (IndexedDB), and then the worker's kept answer for the first script is the app's page. The app opened
 * again says it could not open, and offers 다시 시도.
 */
const openPoisoned = async (tab: Tab, origin: string): Promise<void> => {
  await tab.goto(`${origin}/`);
  await until(tab, APP_DRAWN, "the app drawn");
  const script = firstScript();
  await until(tab, WORKER_KEEPS_FIRST_SCRIPT(script), "the worker active with the app's files");
  // what the person wrote and the server has not got is on the device (IndexedDB): it must stay
  await tab.evaluate(`new Promise((done, fail) => {
    const opened = indexedDB.open("nabom:kept", 1);
    opened.onupgradeneeded = () => opened.result.createObjectStore("outbox");
    opened.onsuccess = () => {
      const writing = opened.result.transaction("outbox", "readwrite");
      writing.objectStore("outbox").put("산책 가기", 1);
      writing.oncomplete = () => { opened.result.close(); done(true); };
      writing.onerror = fail;
    };
    opened.onerror = fail;
  })`);
  await tab.evaluate(`caches.keys().then(async (names) => {
    for (const name of names) {
      const cache = await caches.open(name);
      for (const asked of await cache.keys())
        if (new URL(asked.url).pathname === ${JSON.stringify(script)})
          await cache.put(asked, new Response(${JSON.stringify(readFileSync(join(dist, "index.html"), "utf8"))}, { status: 200, headers: { "content-type": "text/html" } }));
    }
  })`);
  await tab.goto(`${origin}/day`);
  // read again once by itself, and still the page as a script: it says so, in words that do not blame the connection
  await until(tab, SAYS_FAILED, "the words of a page that could not open, and 다시 시도");
};

describe("app.pwa.21: a device whose worker keeps the app's page as a script opens again with 다시 시도", () => {
  test("app.pwa.21: 다시 시도 lets go of the worker and the app's files, the app opens anew, and the device's store is kept", async () => {
    const server = await serveBuild(dist);
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await openPoisoned(tab, server.origin);
      const script = firstScript();
      const shown = await tab.evaluate<number>("performance.timeOrigin");
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      expect(await tab.evaluate<number>("performance.timeOrigin")).toBe(shown);

      await tab.evaluate(`${RETRY}.click()`);
      await until(tab, APP_DRAWN, "the app opened anew");
      // the worker is asked for again and keeps the build's own files: every script it keeps is a script
      await until(
        tab,
        WORKER_KEEPS_FIRST_SCRIPT(script),
        "a worker active again with the app's files",
      );
      const kept = await tab.evaluate<ReadonlyArray<readonly [string, string]>>(KEPT_SCRIPTS);
      expect(kept.filter(([, type]) => !type.includes("javascript"))).toEqual([]);
      expect(
        await tab.evaluate<string>(`new Promise((done, fail) => {
          const opened = indexedDB.open("nabom:kept");
          opened.onsuccess = () => {
            const asked = opened.result.transaction("outbox").objectStore("outbox").get(1);
            asked.onsuccess = () => { opened.result.close(); done(asked.result); };
            asked.onerror = fail;
          };
          opened.onerror = fail;
        })`),
      ).toBe("산책 가기");
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 90_000);
});

describe("app.pwa.27: 다시 시도 with no connection", () => {
  test("app.pwa.27: (QA 2026.12.04-2 P2-2, P3-1) 다시 시도 pressed with no connection keeps the card, the worker and the app's files, looks pressed and says it waits; with the connection back the app opens anew", async () => {
    const server = await serveBuild(dist);
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await openPoisoned(tab, server.origin);
      const script = firstScript();
      const shown = await tab.evaluate<number>("performance.timeOrigin");
      await tab.offline(true);
      await tab.evaluate(`${RETRY}.click()`);
      // nothing to wait on says the page was not let go of: the browser's own time is given to it (two seconds)
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      expect(await tab.evaluate<number>("performance.timeOrigin")).toBe(shown);
      const card = await tab.evaluate<{ disabled: boolean; opacity: number; waits: boolean }>(
        `({ disabled: ${RETRY}.disabled, opacity: Number(getComputedStyle(${RETRY}).opacity), waits: document.body.textContent.includes(${JSON.stringify(m.errors_boot_waiting())}) })`,
      );
      expect(card.disabled).toBe(true);
      expect(card.opacity).toBeLessThan(1);
      expect(card.waits).toBe(true);
      // the worker and its files are what opens the app with no connection: they are kept
      expect(await tab.evaluate<boolean>(WORKER_KEEPS_FIRST_SCRIPT(script))).toBe(true);

      await tab.offline(false);
      await until(tab, APP_DRAWN, "the app opened anew once the connection is back");
      await until(
        tab,
        WORKER_KEEPS_FIRST_SCRIPT(script),
        "a worker active again with the app's files",
      );
      const kept = await tab.evaluate<ReadonlyArray<readonly [string, string]>>(KEPT_SCRIPTS);
      expect(kept.filter(([, type]) => !type.includes("javascript"))).toEqual([]);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 120_000);
});

describe("app.pwa.31: 다시 시도 where the browser says it is online but the server is not reached", () => {
  test("app.pwa.31: (code review arch-043-03) behind a captive portal 다시 시도 keeps the card, the worker and the app's files, and opens the app anew once the server answers", async () => {
    /* the portal of a Wi-Fi with no way out: every address answers its own page, the server's status included */
    let portal = true;
    const server = await serveBuild(dist, 0, (request, response) => {
      if (!portal || (request.url ?? "").split("?")[0] !== "/v1/status") return false;
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end("<html><body>Wi-Fi 로그인</body></html>");
      return true;
    });
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await openPoisoned(tab, server.origin);
      const script = firstScript();
      const shown = await tab.evaluate<number>("performance.timeOrigin");
      expect(await tab.evaluate<boolean>("navigator.onLine")).toBe(true);
      await tab.evaluate(`${RETRY}.click()`);
      // nothing to wait on says the page was not let go of: the browser's own time is given to it (two seconds)
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      expect(await tab.evaluate<number>("performance.timeOrigin")).toBe(shown);
      expect(
        await tab.evaluate<boolean>(
          `document.body.textContent.includes(${JSON.stringify(m.errors_boot_waiting())}) && ${RETRY}.disabled`,
        ),
      ).toBe(true);
      expect(await tab.evaluate<boolean>(WORKER_KEEPS_FIRST_SCRIPT(script))).toBe(true);

      /* the person signs in to the Wi-Fi: the server answers, and the card goes on by itself */
      portal = false;
      await until(tab, APP_DRAWN, "the app opened anew once the server answers");
      await until(
        tab,
        WORKER_KEEPS_FIRST_SCRIPT(script),
        "a worker active again with the app's files",
      );
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 120_000);
});
