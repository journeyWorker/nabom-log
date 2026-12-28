/**
 * A real browser for a test, with nothing added to the repository: the Chrome the machine has, started headless and
 * spoken to over the DevTools protocol (a WebSocket, which Node has). A test asks for what a person would see (the page's
 * title, whether a service worker controls it); it does not poke the app's modules.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { clockShim, OFFSET_ENV } from "./test-clock.ts";

/** Where a Chrome (or the Chromium that Playwright keeps) lives on a developer's Mac and on the CI's Linux runner. */
const candidates = (): ReadonlyArray<string> => {
  const cache = join(homedir(), "Library", "Caches", "ms-playwright");
  const playwright = existsSync(cache)
    ? readdirSync(cache)
        .filter((name) => name.startsWith("chromium-"))
        .map((name) =>
          join(
            cache,
            name,
            "chrome-mac-arm64",
            "Google Chrome for Testing.app",
            "Contents",
            "MacOS",
            "Google Chrome for Testing",
          ),
        )
    : [];
  return [
    process.env["CHROME_BIN"] ?? "",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ...playwright,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((path) => path !== "" && existsSync(path));
};

/** One tab: what it is asked is answered by the page itself. */
export interface Tab {
  /** Opens `url` in this tab and returns when the navigation was committed (a page that failed to load is a page too: it has a title). */
  readonly goto: (url: string) => Promise<void>;
  /** The value of a JavaScript expression in the page; a promise is awaited. */
  readonly evaluate: <Value>(expression: string) => Promise<Value>;
  /** The browser freezes the page as it freezes a tab left in the background: nothing of it runs, and it answers no connection that asks it to let go, until `thaw`. */
  readonly freeze: () => Promise<void>;
  readonly thaw: () => Promise<void>;
  /**
   * `source` runs in every page this tab opens from now on, before the page's own scripts: the document has no root
   * element yet. One that throws as it runs fails the `reload` or the next `evaluate`: what it was to set up is not there.
   */
  readonly beforeLoad: (source: string) => Promise<void>;
  /**
   * The page has a window of `width` by `height` CSS pixels, as a phone has: a screen taller than it scrolls. `scale`:
   * the device's pixels to one of them (1 when it is not given); from 1.5 the browser scrolls off the main thread what it
   * would keep on it for the sake of its letters.
   */
  readonly viewport: (width: number, height: number, scale?: number) => Promise<void>;
  /**
   * The page is asked for the device's settings (`prefers-reduced-motion: reduce`, `prefers-color-scheme: dark`) as a
   * device with them on does; one not named is off (motion as it is, light). It can be asked again while the page is open.
   */
  readonly media: (asked: {
    readonly reduceMotion?: boolean;
    readonly dark?: boolean;
  }) => Promise<void>;
  /** The page's main thread runs `rate` times slower, as on a loaded machine or a weak phone (1: as it is). */
  readonly throttleCpu: (rate: number) => Promise<void>;
  /** The page has no connection (`navigator.onLine` false, `offline` said) until it is given one back (`online` said). */
  readonly offline: (off: boolean) => Promise<void>;
  /** One step of a finger as the touch panel sends it (the page gets touch and pointer events): it goes down, moves, and is lifted. `at` (ms of the machine's clock) is the time the page is told it happened (`event.timeStamp`), whenever it is sent. */
  readonly touch: (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
    at?: number,
  ) => Promise<void>;
  /** A key pressed and let go, as the keyboard sends it (`Tab`, `Escape`, `Enter`): the browser does what the key does (Tab moves the focus, Enter presses the button that has it). */
  readonly key: (key: "Tab" | "Escape" | "Enter") => Promise<void>;
  /** A press of the mouse's main button at `x`, `y` (CSS pixels of the window): down, then up. `at`: as `touch`'s. */
  readonly click: (x: number, y: number, at?: number) => Promise<void>;
  /** The first element `selector` finds is drawn as one under a finger (`:active`) for as long as it is in the page. A phone goes on drawing it so for a moment after the finger is lifted, while the page is already about the press; how much of that moment a machine is given is not a test's to say. */
  readonly holdActive: (selector: string) => Promise<void>;
  /** One step of the mouse with its main button: pressed, moved while it is held, or let go. */
  readonly mouse: (
    type: "mousePressed" | "mouseMoved" | "mouseReleased",
    x: number,
    y: number,
  ) => Promise<void>;
  /** What the tab shows now, as a PNG of its window (`full`: the whole page, scrolled parts too). */
  readonly screenshot: (full?: boolean) => Promise<Buffer>;
  /** The tab is brought to the front of its window: the tabs it was beside are hidden, as when a person switches tabs. */
  readonly show: () => Promise<void>;
  /**
   * The address the tab shows, asked of the browser and not of the page: a page the tab is leaving for another (the
   * tab's empty page after a back) cannot answer while it goes.
   */
  readonly address: () => Promise<string>;
  /** The tab's own list of entries, as the long press of the back button shows it: which one it is on and their addresses. */
  readonly entries: () => Promise<{
    readonly index: number;
    readonly urls: ReadonlyArray<string>;
  }>;
  /**
   * The browser's back, as its button, Alt+← and the phone's back key and gesture go (`BACK_BUTTON`): the entry before,
   * past those Chrome skips. It throws when the browser has none to go to. A tab of the profile's own context only.
   */
  readonly back: () => Promise<void>;
  /** Two of the browser's backs asked together (a repeated back key, a gesture that lands twice): the second does not wait for the page. */
  readonly backTwice: () => Promise<void>;
  /** The browser's forward, as its button goes: the entry after this one, past those Chrome skips. */
  readonly forward: () => Promise<void>;
  /**
   * The browser's reload, as a person pulls it or as an installed app that is opened again: the same entry, a new page.
   * It ends once the new document answers (until the reload is committed the old one does, with the screen it had).
   */
  readonly reload: () => Promise<void>;
  /** Text typed into what has the focus, as a keyboard's composed text arrives (`input` events, no key presses). */
  readonly type: (text: string) => Promise<void>;
  /** A syllable put together by the keyboard, step by step (`ㄱ`, `가`), and done with the last of `steps`. */
  readonly compose: (...steps: ReadonlyArray<string>) => Promise<void>;
  /**
   * The service workers of `origin` in this tab's browser context are let go of, registrations and all, as clearing the
   * site's data lets go of them (`Storage.clearDataForOrigin`); the rest of what the site keeps stays. It returns once
   * they are gone.
   */
  readonly forgetServiceWorkers: (origin: string) => Promise<void>;
  readonly close: () => Promise<void>;
}

export interface Browser {
  /** A new tab, as a person opens one: it shares what the browser keeps (service workers, storage) with the others. */
  readonly newTab: (options?: { readonly window?: boolean }) => Promise<Tab>;
  /**
   * Starts again with nothing kept (storage, IndexedDB, service workers, caches), as a new profile has it: the tabs
   * opened after it are in a browser context of their own (CDP `Target.createBrowserContext`); the one before is
   * disposed with its tabs.
   */
  readonly renew: () => Promise<void>;
  readonly quit: () => Promise<void>;
}

interface Reply {
  readonly id?: number;
  readonly result?: Record<string, unknown>;
  readonly error?: { readonly message: string };
}

/** What is thrown for a script of `beforeLoad` that threw, before what it said. */
const BEFORE_LOAD_THREW = "a script of beforeLoad threw";

const STARTUP_MS = 20_000;
/** How long a browser whose DevTools pipe broke has to end before the break is a failure of its own. */
const PIPE_END_MS = 2000;
/** The longest a reload takes to bring its new document. */
const RELOAD_MS = 30_000;

const watched = new WeakSet<ChildProcess>();

/**
 * The DevTools pipe of `child`, for as long as the child lives. A browser that ends with something it was sent still
 * unread resets the pipe (Linux: `read ECONNRESET`, before its exit is heard; macOS sends no such error), and that is
 * its end: its exit says how it went. A break with the browser still running `PIPE_END_MS` later is a failure, thrown
 * as it came. Once per child: the pipe can break after every ask is over (a browser killed, or one that quit).
 */
const watchPipe = (child: ChildProcess): void => {
  if (watched.has(child)) return;
  watched.add(child);
  const ended = (): boolean => child.exitCode !== null || child.signalCode !== null;
  const broke = (error: Error): void => {
    if (ended()) return;
    const timer = setTimeout(() => {
      if (!ended()) throw error;
    }, PIPE_END_MS);
    child.once("exit", () => clearTimeout(timer));
  };
  (child.stdio[3] as Writable | null | undefined)?.on("error", broke);
  (child.stdio[4] as Readable | null | undefined)?.on("error", broke);
};

/**
 * An extension of the test's own (`back-button/`): its worker presses the browser's back and forward for a tab
 * (`chrome.tabs.goBack`, `goForward`). That is the browser's own `NavigationController::GoBack`, as
 * the toolbar's button, Alt+← and Android's back key and gesture go, so Chrome skips the entries its history manipulation
 * intervention marks (an entry added with no user activation, or after a back with no press since). A script's
 * `history.back()`, the mouse's back button and DevTools' `Page.navigateToHistoryEntry` go to the entry before whatever
 * it is, and a headless Chrome sends no key to its accelerators: none of them proves what a person's back does.
 * https://chromium.googlesource.com/chromium/src/+/main/docs/history_manipulation_intervention.md
 */
const BACK_BUTTON = fileURLToPath(new URL("./back-button/", import.meta.url));

/**
 * One message of the DevTools pipe (`--remote-debugging-pipe`): JSON ended by a NUL. A browser that ends, or does not
 * answer in `within` ms, fails it with what happened, rather than leaving the test to wait for the run's time limit.
 */
export const askPipe = async (
  child: ChildProcess,
  method: string,
  params: Record<string, unknown>,
  within = STARTUP_MS,
): Promise<Record<string, unknown>> => {
  const into = child.stdio[3] as Writable | null | undefined;
  const out = child.stdio[4] as Readable | null | undefined;
  if (into == null || out == null) throw new Error("the browser has no DevTools pipe");
  const { promise, resolve, reject } = Promise.withResolvers<Record<string, unknown>>();
  let seen = "";
  const read = (chunk: Buffer): void => {
    seen += chunk.toString();
    const end = seen.indexOf("\0");
    if (end < 0) return;
    const reply = JSON.parse(seen.slice(0, end)) as Reply;
    if (reply.error !== undefined) reject(new Error(`${method}: ${reply.error.message}`));
    else resolve(reply.result ?? {});
  };
  const exited = (code: number | null, signal: NodeJS.Signals | null): void =>
    reject(new Error(`${method}: the browser exited (${code ?? signal})`));
  const timer = setTimeout(() => reject(new Error(`${method}: no answer in ${within} ms`)), within);
  watchPipe(child);
  out.on("data", read);
  child.once("exit", exited);
  if (child.exitCode !== null || child.signalCode !== null)
    exited(child.exitCode, child.signalCode);
  else into.write(`${JSON.stringify({ id: 1, method, params })}\0`);
  try {
    return await promise;
  } finally {
    clearTimeout(timer);
    out.off("data", read);
    child.off("exit", exited);
  }
};

/** Starts the browser with a profile of its own (empty: no service worker, no storage) that is removed when it quits. */
export const launchBrowser = async (): Promise<Browser> => {
  const [binary] = candidates();
  if (binary === undefined)
    throw new Error(
      "the browser test needs a real Chrome and found none: install Google Chrome or Chromium, or set CHROME_BIN to its executable (a skipped run would prove nothing about the service worker)",
    );
  const profile = mkdtempSync(join(tmpdir(), "nabom-chrome-"));
  const child: ChildProcess = spawn(
    binary,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--no-sandbox",
      /* the DevTools pipe loads the extension of the back button (`Extensions.loadUnpacked` is asked only there) */
      "--remote-debugging-pipe",
      "--enable-unsafe-extension-debugging",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] },
  );
  const endpoint = await new Promise<string>((resolve, reject) => {
    let seen = "";
    const timer = setTimeout(
      () => reject(new Error(`the browser did not start in ${STARTUP_MS} ms: ${seen}`)),
      STARTUP_MS,
    );
    child.stderr?.on("data", (chunk: Buffer) => {
      seen += chunk.toString();
      const found = /DevTools listening on (ws:\/\/\S+)/.exec(seen);
      if (found?.[1] !== undefined) {
        clearTimeout(timer);
        resolve(found[1]);
      }
    });
    child.once("exit", (code) => reject(new Error(`the browser exited (${code}): ${seen}`)));
  });

  const socket = new WebSocket(endpoint);
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener("error", () => reject(new Error("no DevTools connection")), {
      once: true,
    });
  });
  let last = 0;
  const waiting = new Map<number, PromiseWithResolvers<Record<string, unknown>>>();
  socket.addEventListener("message", (event) => {
    const reply = JSON.parse(String(event.data)) as Reply;
    if (reply.id === undefined) return;
    const asked = waiting.get(reply.id);
    waiting.delete(reply.id);
    if (reply.error !== undefined) asked?.reject(new Error(reply.error.message));
    else asked?.resolve(reply.result ?? {});
  });
  const send = (
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<Record<string, unknown>> => {
    last += 1;
    const asked = Promise.withResolvers<Record<string, unknown>>();
    waiting.set(last, asked);
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
    return asked.promise;
  };
  const { id: extension } = (await askPipe(child, "Extensions.loadUnpacked", {
    path: BACK_BUTTON,
  })) as { id: string };
  /* the extension's worker, held by the DevTools session (a worker DevTools is attached to is not stopped when idle) */
  const worker = await (async (): Promise<string> => {
    const until = Date.now() + STARTUP_MS;
    while (Date.now() < until) {
      const { targetInfos } = (await send("Target.getTargets")) as {
        targetInfos: ReadonlyArray<{ targetId: string; type: string; url: string }>;
      };
      const found = targetInfos.find(
        (each) =>
          each.type === "service_worker" && each.url.startsWith(`chrome-extension://${extension}/`),
      );
      if (found !== undefined) {
        const { sessionId } = (await send("Target.attachToTarget", {
          targetId: found.targetId,
          flatten: true,
        })) as { sessionId: string };
        return sessionId;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`the back button's worker did not start in ${STARTUP_MS} ms`);
  })();
  /** The browser's own back or forward for the tab `targetId` is (`BACK_BUTTON`); it throws when the browser has none to go to. */
  const press = async (targetId: string, way: "back" | "back-twice" | "forward"): Promise<void> => {
    const answer = (await send(
      "Runtime.evaluate",
      { expression: `travel(${JSON.stringify(targetId)}, "${way}")`, awaitPromise: true },
      worker,
    )) as { exceptionDetails?: { text: string; exception?: { description?: string } } };
    if (answer.exceptionDetails !== undefined)
      throw new Error(
        `the browser's ${way}: ${answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text}`,
      );
  };
  /* the browser context new tabs open in: the profile's own until `renew` makes one */
  let context: string | undefined;

  return {
    newTab: async (options = {}) => {
      const { targetId } = (await send("Target.createTarget", {
        url: "about:blank",
        /* a context of its own has no window of the profile's to open a tab in: each tab is a window of its own */
        newWindow: options.window === true || context !== undefined,
        ...(context === undefined ? {} : { browserContextId: context }),
      })) as {
        targetId: string;
      };
      const { sessionId } = (await send("Target.attachToTarget", { targetId, flatten: true })) as {
        sessionId: string;
      };
      // the page has the clock of the run (`test-clock.ts`), if it has one: the page and the test must agree on what day it is
      const offset = Number(process.env[OFFSET_ENV]);
      if (Number.isFinite(offset) && offset !== 0) {
        await send("Page.enable", {}, sessionId);
        await send(
          "Page.addScriptToEvaluateOnNewDocument",
          { source: clockShim(offset) },
          sessionId,
        );
      }
      /* put before what is asked of the page once the tab has a script of `beforeLoad` */
      let guard = "";
      const evaluate = async <Value>(expression: string): Promise<Value> => {
        const answer = (await send(
          "Runtime.evaluate",
          { expression: `${guard}${expression}`, awaitPromise: true, returnByValue: true },
          sessionId,
        )) as {
          result: { value: Value };
          exceptionDetails?: { text: string; exception?: { description?: string } };
        };
        if (answer.exceptionDetails !== undefined)
          throw new Error(
            answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text,
          );
        return answer.result.value;
      };
      return {
        goto: async (url) => {
          await send("Page.navigate", { url }, sessionId);
        },
        evaluate,
        viewport: async (width, height, scale = 1) => {
          await send(
            "Emulation.setDeviceMetricsOverride",
            { width, height, deviceScaleFactor: scale, mobile: scale > 1 },
            sessionId,
          );
        },
        media: async ({ reduceMotion = false, dark = false }) => {
          await send(
            "Emulation.setEmulatedMedia",
            {
              features: [
                {
                  name: "prefers-reduced-motion",
                  value: reduceMotion ? "reduce" : "no-preference",
                },
                { name: "prefers-color-scheme", value: dark ? "dark" : "light" },
              ],
            },
            sessionId,
          );
        },
        throttleCpu: async (rate) => {
          await send("Emulation.setCPUThrottlingRate", { rate }, sessionId);
        },
        offline: async (off) => {
          await send("Network.enable", {}, sessionId);
          await send(
            "Network.emulateNetworkConditions",
            { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
            sessionId,
          );
        },
        touch: async (type, x, y, at) => {
          await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
          await send(
            "Input.dispatchTouchEvent",
            {
              type,
              touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
              ...(at === undefined ? {} : { timestamp: at / 1000 }),
            },
            sessionId,
          );
        },
        key: async (key) => {
          const code = { Tab: 9, Escape: 27, Enter: 13 }[key];
          /* Enter is a key that types (`\r`): the browser presses the focused button only for a key down that carries it */
          const text = key === "Enter" ? { text: "\r" } : {};
          for (const type of [key === "Enter" ? "keyDown" : "rawKeyDown", "keyUp"] as const)
            await send(
              "Input.dispatchKeyEvent",
              {
                type,
                key,
                code: key,
                windowsVirtualKeyCode: code,
                nativeVirtualKeyCode: code,
                ...(type === "keyUp" ? {} : text),
              },
              sessionId,
            );
        },
        holdActive: async (selector) => {
          await send("DOM.enable", {}, sessionId);
          await send("CSS.enable", {}, sessionId);
          const { root } = (await send("DOM.getDocument", {}, sessionId)) as {
            root: { nodeId: number };
          };
          const node = await send("DOM.querySelector", { nodeId: root.nodeId, selector }, sessionId);
          const held = { ...node, forcedPseudoClasses: ["active"] };
          await send("CSS.forcePseudoState", held, sessionId);
        },
        click: async (x, y, at) => {
          for (const type of ["mousePressed", "mouseReleased"] as const)
            await send(
              "Input.dispatchMouseEvent",
              {
                type,
                x,
                y,
                button: "left",
                buttons: type === "mousePressed" ? 1 : 0,
                clickCount: 1,
                ...(at === undefined ? {} : { timestamp: at / 1000 }),
              },
              sessionId,
            );
        },
        mouse: async (type, x, y) => {
          await send(
            "Input.dispatchMouseEvent",
            {
              type,
              x,
              y,
              button: "left",
              buttons: type === "mouseReleased" ? 0 : 1,
              clickCount: type === "mouseMoved" ? 0 : 1,
            },
            sessionId,
          );
        },
        screenshot: async (full = false) => {
          const shot = await send(
            "Page.captureScreenshot",
            { format: "png", captureBeyondViewport: full },
            sessionId,
          );
          return Buffer.from(String(shot["data"]), "base64");
        },
        freeze: async () => {
          await send("Page.enable", {}, sessionId);
          await send("Page.setWebLifecycleState", { state: "frozen" }, sessionId);
        },
        thaw: async () => {
          await send("Page.setWebLifecycleState", { state: "active" }, sessionId);
        },
        beforeLoad: async (source) => {
          await send("Page.enable", {}, sessionId);
          await send(
            "Page.addScriptToEvaluateOnNewDocument",
            {
              source: `try { ${source}\n} catch (error) { window.__beforeLoadThrew = String(error); }`,
            },
            sessionId,
          );
          guard = `if (window.__beforeLoadThrew !== undefined) throw new Error("${BEFORE_LOAD_THREW}: " + window.__beforeLoadThrew);\n`;
        },
        show: async () => {
          await send("Target.activateTarget", { targetId });
        },
        address: async () => {
          const { targetInfo } = (await send("Target.getTargetInfo", { targetId })) as {
            targetInfo: { url: string };
          };
          return targetInfo.url;
        },
        entries: async () => {
          const list = (await send("Page.getNavigationHistory", {}, sessionId)) as {
            currentIndex: number;
            entries: ReadonlyArray<{ url: string }>;
          };
          return { index: list.currentIndex, urls: list.entries.map((entry) => entry.url) };
        },
        back: () => press(targetId, "back"),
        backTwice: () => press(targetId, "back-twice"),
        forward: () => press(targetId, "forward"),
        reload: async () => {
          /* the document that goes answers every ask until the reload is committed: it is marked, and the reload ends once a document without the mark answers */
          await evaluate("window.__goesOnReload = true");
          await send("Page.reload", {}, sessionId);
          const until = Date.now() + RELOAD_MS;
          for (;;) {
            const fresh = await evaluate<boolean>("window.__goesOnReload !== true").catch(
              (error: unknown) => {
                if (String(error).includes(BEFORE_LOAD_THREW)) throw error;
                return false;
              },
            );
            if (fresh) return;
            if (Date.now() > until)
              throw new Error(`the reload did not bring a new document in ${RELOAD_MS} ms`);
            const { promise: rest, resolve } = Promise.withResolvers<void>();
            setTimeout(resolve, 50);
            await rest;
          }
        },
        type: async (text) => {
          await send("Input.insertText", { text }, sessionId);
        },
        compose: async (...steps) => {
          for (const text of steps)
            await send(
              "Input.imeSetComposition",
              { text, selectionStart: text.length, selectionEnd: text.length },
              sessionId,
            );
          await send("Input.insertText", { text: steps.at(-1) ?? "" }, sessionId);
        },
        forgetServiceWorkers: async (origin) => {
          await send(
            "Storage.clearDataForOrigin",
            { origin, storageTypes: "service_workers" },
            sessionId,
          );
        },
        close: async () => {
          await send("Target.closeTarget", { targetId });
        },
      };
    },
    renew: async () => {
      if (context !== undefined)
        await send("Target.disposeBrowserContext", { browserContextId: context });
      ({ browserContextId: context } = (await send("Target.createBrowserContext")) as {
        browserContextId: string;
      });
    },
    quit: async () => {
      socket.close();
      const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
      child.kill("SIGKILL");
      await exited;
      // Chrome's helper processes outlive the main one by a moment and still write to the profile (ENOTEMPTY on Linux).
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    },
  };
};
