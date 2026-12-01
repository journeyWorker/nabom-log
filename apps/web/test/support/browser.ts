/**
 * A real browser for a test, with nothing added to the repository: the Chrome the machine has, started headless and
 * spoken to over the DevTools protocol (a WebSocket, which Node has). A test asks for what a person would see (the page's
 * title, whether a service worker controls it); it does not poke the app's modules.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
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
  /** `source` runs in every page this tab opens from now on, before the page's own scripts. */
  readonly beforeLoad: (source: string) => Promise<void>;
  /** The page has a window of `width` by `height` CSS pixels, as a phone has: a screen taller than it scrolls. */
  readonly viewport: (width: number, height: number) => Promise<void>;
  /** The page is asked for reduced motion (`prefers-reduced-motion: reduce`), as a device with the setting on does. */
  readonly reduceMotion: () => Promise<void>;
  /** The page's main thread runs `rate` times slower, as on a loaded machine or a weak phone (1: as it is). */
  readonly throttleCpu: (rate: number) => Promise<void>;
  /** One step of a finger as the touch panel sends it (the page gets touch and pointer events): it goes down, moves, and is lifted. */
  readonly touch: (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
  ) => Promise<void>;
  /** A key pressed and let go, as the keyboard sends it (`Tab`, `Escape`, `Enter`): the browser does what the key does (Tab moves the focus, Enter presses the button that has it). */
  readonly key: (key: "Tab" | "Escape" | "Enter") => Promise<void>;
  /** A press of the mouse's main button at `x`, `y` (CSS pixels of the window): down, then up. */
  readonly click: (x: number, y: number) => Promise<void>;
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
  /** The tab's own list of entries, as the long press of the back button shows it: which one it is on and their addresses. */
  readonly entries: () => Promise<{
    readonly index: number;
    readonly urls: ReadonlyArray<string>;
  }>;
  /** The browser's back (its button, the phone's back key): the browser goes to the entry before, not a script of the page. */
  readonly back: () => Promise<void>;
  /** The browser's forward: the entry after this one. */
  readonly forward: () => Promise<void>;
  /** The browser's reload, as a person pulls it or as an installed app that is opened again: the same entry, a new page. */
  readonly reload: () => Promise<void>;
  /** Text typed into what has the focus, as a keyboard's composed text arrives (`input` events, no key presses). */
  readonly type: (text: string) => Promise<void>;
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

const STARTUP_MS = 20_000;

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
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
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
      const evaluate = async <Value>(expression: string): Promise<Value> => {
        const answer = (await send(
          "Runtime.evaluate",
          { expression, awaitPromise: true, returnByValue: true },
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
        viewport: async (width, height) => {
          await send(
            "Emulation.setDeviceMetricsOverride",
            { width, height, deviceScaleFactor: 1, mobile: false },
            sessionId,
          );
        },
        reduceMotion: async () => {
          await send(
            "Emulation.setEmulatedMedia",
            { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
            sessionId,
          );
        },
        throttleCpu: async (rate) => {
          await send("Emulation.setCPUThrottlingRate", { rate }, sessionId);
        },
        touch: async (type, x, y) => {
          await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
          await send(
            "Input.dispatchTouchEvent",
            { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] },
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
        click: async (x, y) => {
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
          await send("Page.addScriptToEvaluateOnNewDocument", { source }, sessionId);
        },
        show: async () => {
          await send("Target.activateTarget", { targetId });
        },
        entries: async () => {
          const list = (await send("Page.getNavigationHistory", {}, sessionId)) as {
            currentIndex: number;
            entries: ReadonlyArray<{ url: string }>;
          };
          return { index: list.currentIndex, urls: list.entries.map((entry) => entry.url) };
        },
        back: async () => {
          const list = (await send("Page.getNavigationHistory", {}, sessionId)) as {
            currentIndex: number;
            entries: ReadonlyArray<{ id: number }>;
          };
          const before = list.entries[list.currentIndex - 1];
          if (before === undefined) throw new Error("the tab has no entry before this one");
          await send("Page.navigateToHistoryEntry", { entryId: before.id }, sessionId);
        },
        forward: async () => {
          const list = (await send("Page.getNavigationHistory", {}, sessionId)) as {
            currentIndex: number;
            entries: ReadonlyArray<{ id: number }>;
          };
          const after = list.entries[list.currentIndex + 1];
          if (after === undefined) throw new Error("the tab has no entry after this one");
          await send("Page.navigateToHistoryEntry", { entryId: after.id }, sessionId);
        },
        reload: async () => {
          await send("Page.reload", {}, sessionId);
        },
        type: async (text) => {
          await send("Input.insertText", { text }, sessionId);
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
