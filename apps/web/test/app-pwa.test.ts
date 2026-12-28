import type * as Router from "@tanstack/react-router";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import type { InstallGuide as InstallGuideOnThisDevice } from "~/features/install-guide/index.ts";
import type { usePrefs as usePrefsOnThisDevice } from "~/shared/prefs/index.ts";
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { NOTICES_FILE } from "~/shared/pwa/notices-file.ts";
import { MonthView } from "~/widgets/day-calendar/ui/month-view.tsx";
import { CACHE_VERSION, verdictOf } from "~/shared/auth/persist.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf } from "./support/screen.ts";
import { emptyCaches, keepIn, SCOPE, startWorker } from "./support/service-worker.ts";
import { monthWorld } from "./support/world.ts";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  Link: ({ children }: { children: unknown }) => createElement("a", null, children as never),
}));

const web = new URL("../", import.meta.url);
const IOS_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36";

/** A PNG's width and height, from its header; the file must be a PNG (its eight signature bytes). */
const sizeOfBytes = (bytes: Buffer): readonly [number, number] => {
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

/**
 * The app as `vp build` makes it (what is shipped: its manifest, its page, its service worker), built once for the
 * scenarios that read it. It goes to a folder of the temporary directory, never into the repository.
 */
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
const builtFile = (name: string): Buffer => readFileSync(join(dist, name));
/** The files of the build that are the app's frame: every file but the worker's own. */
const frame = (): ReadonlyArray<string> =>
  readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `/${join(entry.parentPath, entry.name).slice(dist.length + 1)}`)
    .filter((path) => path !== "/sw.js")
    // not the app's frame: the settings' licences ask the server for the notices, and a first install must not grow by them
    .filter((path) => path !== `/${NOTICES_FILE}`)
    // read as the Worker is deployed, and served to nobody: a worker that asked for it would not install
    .filter((path) => path !== "/_headers")
    .toSorted();

/** The manifest as the browser reads it to install the app: the fields the scenarios hold the app to. */
const Icon = Schema.Struct({
  src: Schema.String,
  sizes: Schema.String,
  type: Schema.Literal("image/png"),
  purpose: Schema.optionalKey(Schema.String),
});
const Manifest = Schema.Struct({
  name: Schema.Literal("나봄로그"),
  display: Schema.String,
  theme_color: Schema.String.check(Schema.isPattern(/^#[0-9a-fA-F]{6}$/)),
  icons: Schema.Array(Icon),
});
const readManifest = Schema.decodeUnknownSync(Schema.fromJsonString(Manifest));

interface Device {
  readonly agent: string;
  readonly standalone?: boolean;
  /** What the device's storage holds; it outlives one launch of the app. */
  readonly storage?: Map<string, string>;
}

/**
 * A device with the app opened on it: `run` is given the install guide and the device's view settings as read at this
 * launch. The modules are read anew each time (they listen to `window` and keep what they heard when first read).
 */
const onDevice = async <Result>(
  device: Device,
  run: (modules: {
    readonly InstallGuide: typeof InstallGuideOnThisDevice;
    readonly prefs: typeof usePrefsOnThisDevice;
  }) => Result,
): Promise<Awaited<Result>> => {
  vi.resetModules();
  const storage = device.storage ?? new Map<string, string>();
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: device.standalone === true }),
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  vi.stubGlobal("navigator", {
    userAgent: device.agent,
    maxTouchPoints: 5,
    standalone: device.standalone === true && device.agent === IOS_SAFARI,
    onLine: true,
  });
  try {
    // dynamic on purpose: the modules read `window` when they are first read, so each launch reads them again
    const { InstallGuide } = await import("~/features/install-guide/index.ts");
    const { usePrefs } = await import("~/shared/prefs/index.ts");
    return await run({ InstallGuide, prefs: usePrefs });
  } finally {
    vi.unstubAllGlobals();
  }
};

const guideWords = (device: Device) =>
  onDevice(device, ({ InstallGuide }) => wordsOf(screenOf(createElement(InstallGuide, {}))));

describe("app.pwa.01: what the browser reads to install the app", () => {
  beforeAll(built, BUILD_MS);
  test("app.pwa.01: the built manifest has the name, a window of its own, a green theme and three PNG icons that are files of the right size", () => {
    const manifest = readManifest(builtFile("manifest.webmanifest").toString("utf8"));
    expect(manifest.display).toBe("standalone");
    // green: the green channel leads the other two
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) =>
      Number.parseInt(manifest.theme_color.slice(at, at + 2), 16),
    );
    expect(green).toBeGreaterThan(red);
    expect(green).toBeGreaterThan(blue);
    const iconsOf = (sizes: string, purpose: string | undefined) =>
      manifest.icons.filter((icon) => icon.sizes === sizes && icon.purpose === purpose);
    const plain = iconsOf("192x192", undefined);
    const large = iconsOf("512x512", undefined);
    const maskable = iconsOf("512x512", "maskable");
    expect([plain.length, large.length, maskable.length]).toEqual([1, 1, 1]);
    // each icon the manifest points at is a file of the build, a PNG as wide and high as it says
    for (const icon of [...plain, ...large, ...maskable]) {
      const [width, height] = icon.sizes.split("x").map(Number);
      expect(sizeOfBytes(builtFile(icon.src.slice(1)))).toEqual([width, height]);
    }
  });
});

describe("app.pwa.02: no 앱 설치 where the browser has not said it can install", () => {
  test("app.pwa.02: a browser that has not offered the install has no button, and neither has an app already installed", async () => {
    expect(await guideWords({ agent: ANDROID })).not.toContain(m.install_button());
    expect(await guideWords({ agent: ANDROID, standalone: true })).not.toContain(
      m.install_button(),
    );
    expect(await guideWords({ agent: IOS_SAFARI })).not.toContain(m.install_button());
  });
});

describe("app.pwa.03: the steps on an iPhone", () => {
  beforeAll(built, BUILD_MS);
  test("app.pwa.03: Safari on an iPhone is offered the steps, the icon is 180 px, and closing them is kept on the device", async () => {
    const storage = new Map<string, string>();
    expect(await guideWords({ agent: IOS_SAFARI, storage })).toContain(m.install_ios_open());
    const { window } = new JSDOM(builtFile("index.html").toString("utf8"));
    const href = window.document
      .querySelector('link[rel="apple-touch-icon"]')
      ?.getAttribute("href");
    window.document.defaultView?.close();
    expect(href).toBe("/icons/apple-touch-icon-180.png");
    expect(sizeOfBytes(builtFile("icons/apple-touch-icon-180.png"))).toEqual([180, 180]);
    await onDevice({ agent: IOS_SAFARI, storage }, ({ prefs }) => {
      expect(prefs.getState().installDismissed).toBe(false);
      prefs.getState().dismissInstall();
    });
    // the next launch of the app on this device reads what was kept
    const later = await onDevice(
      { agent: IOS_SAFARI, storage },
      ({ prefs }) => prefs.getState().installDismissed,
    );
    expect(later).toBe(true);
    // another device has kept nothing
    expect(
      await onDevice({ agent: IOS_SAFARI }, ({ prefs }) => prefs.getState().installDismissed),
    ).toBe(false);
  });
});

describe("app.pwa.04: the installed iOS app", () => {
  test("app.pwa.04: the same iPhone and Safari offer the steps in a tab and none from the home screen", async () => {
    expect(await guideWords({ agent: IOS_SAFARI })).toContain(m.install_ios_open());
    expect(await guideWords({ agent: IOS_SAFARI, standalone: true })).not.toContain(
      m.install_ios_open(),
    );
  });
});

describe("app.pwa.05: the installed app is a window of its own that can be zoomed", () => {
  beforeAll(built, BUILD_MS);
  test("app.pwa.05: the built page links the manifest, which says standalone, and its viewport does not stop the zoom", () => {
    const page = new JSDOM(builtFile("index.html").toString("utf8")).window.document;
    const link = page.querySelector('link[rel="manifest"]')?.getAttribute("href");
    expect(link).toBe("/manifest.webmanifest");
    expect(readManifest(builtFile((link ?? "").slice(1)).toString("utf8")).display).toBe(
      "standalone",
    );
    const viewport = new Map(
      (page.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "")
        .split(",")
        .map((part) => part.split("=").map((piece) => piece.trim()) as [string, string]),
    );
    expect(viewport.get("width")).toBe("device-width");
    // zoom stops with `user-scalable=no` (or 0) and with a `maximum-scale` below what low vision needs (WCAG 1.4.4: 2)
    expect(["no", "0"]).not.toContain(viewport.get("user-scalable"));
    expect(Number(viewport.get("maximum-scale") ?? "5")).toBeGreaterThanOrEqual(2);
    expect(Number(viewport.get("minimum-scale") ?? "1")).toBeLessThanOrEqual(1);
  });
});

describe("app.pwa.07: what the service worker keeps", () => {
  beforeAll(built, BUILD_MS);

  test("app.pwa.07: installing keeps the files of the app's frame and nothing the server answers, and the server's paths are not answered from it", async () => {
    const worker = await startWorker(dist);
    expect(worker.cached()).toEqual([]);
    await worker.install();
    await worker.activate();
    // what the worker keeps is the app's frame: every file of the build that is the app, and no other
    expect(worker.cached().toSorted()).toEqual(frame());
    expect(worker.asked.every((url) => !/\/(v1|api|mcp)(\/|$)/.test(url))).toBe(true);
    const asked = worker.asked.length;

    // a file of the frame and the pages of the app are answered by the worker, with no connection asked
    const asset = frame().find((path) => path.startsWith("/assets/") && path.endsWith(".js")) ?? "";
    const script = await worker.request(asset);
    expect(script.by).toBe("worker");
    expect(Buffer.from(await script.response.arrayBuffer())).toEqual(builtFile(asset.slice(1)));
    for (const page of ["/", "/calendar", "/day/2026-11-25"]) {
      const answered = await worker.request(page, { navigate: true });
      expect(answered.by).toBe("worker");
      expect(await answered.response.text()).toBe(builtFile("index.html").toString("utf8"));
    }
    expect(worker.asked).toHaveLength(asked);

    // the server's paths are left to the network, as a read, a write, a file opened by address or the sign-in
    const server: ReadonlyArray<readonly [string, { method?: string; navigate?: boolean }]> = [
      ["/v1/days/2026-11-25", {}],
      ["/v1/photos", { method: "QUERY" }],
      ["/v1/photos", { method: "POST" }],
      ["/v1/exports/exp_1/bundle", { navigate: true }],
      ["/api/auth/get-session", {}],
      ["/mcp", { navigate: true }],
    ];
    for (const [path, options] of server) {
      const answered = await worker.request(path, options);
      expect(answered.by).toBe("network");
      expect(await answered.response.json()).toEqual({ ok: true, data: "from the server" });
    }
    // and none of those answers was kept
    expect(worker.cached().toSorted()).toEqual(frame());

    // with no connection the pages of the app still open, and a server path is not answered with the app's page
    worker.online(false);
    expect((await worker.request("/calendar", { navigate: true })).by).toBe("worker");
    await expect(worker.request("/v1/days/2026-11-25")).rejects.toThrow();
    await expect(worker.request("/v1/exports/exp_1/bundle", { navigate: true })).rejects.toThrow();
  });
});

describe("app.pwa.33: a build comes in while the app is open for a moment only", () => {
  beforeAll(built, BUILD_MS);
  const pathsOf = (urls: ReadonlyArray<string>): ReadonlyArray<string> =>
    urls.map((url) => new URL(url).pathname);

  test("app.pwa.33: the install asks for several files at a time, and one that was cut goes on with the files it had not kept", async () => {
    const caches = emptyCaches();
    const cut = await startWorker(dist, caches);
    let answered = 0;
    let open = 0;
    let most = 0;
    // the connection answers forty files, each a turn of the event loop late, and then no more: the app was closed
    cut.holds(async () => {
      open += 1;
      most = Math.max(most, open);
      if (answered === 40) return new Promise<never>(() => {});
      answered += 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
      open -= 1;
    });
    void cut.install();
    await vi.waitFor(() => expect(cut.cached()).toHaveLength(40));
    expect(most).toBeGreaterThanOrEqual(6);
    expect(most).toBeLessThanOrEqual(10);

    const kept = cut.cached();
    const next = await startWorker(dist, caches);
    await next.install();
    expect(pathsOf(next.asked).toSorted()).toEqual(frame().filter((path) => !kept.includes(path)));
    expect(next.cached().toSorted()).toEqual(frame());
  });

  test("app.pwa.34: on a device with the files of a worker made by Workbox, only what is new is asked for, and the older build's files stay until the new worker takes over", async () => {
    // the name and the addresses Workbox 7 keeps a build's files under: what the devices in use have
    const name = `workbox-precache-v2-${SCOPE}`;
    const shared = frame().filter((path) => path.startsWith("/assets/"));
    const older = ["/assets/older-0a1b2c3d.js", "/index.html?__WB_REVISION__=older"];
    const caches = emptyCaches();
    await keepIn(caches, name, [...shared, ...older]);

    const worker = await startWorker(dist, caches);
    await worker.install();
    expect(pathsOf(worker.asked).toSorted()).toEqual(
      frame().filter((path) => !shared.includes(path)),
    );
    expect(worker.cached()).toContain("/assets/older-0a1b2c3d.js");
    expect(worker.cached().filter((path) => path === "/index.html")).toHaveLength(2);

    await worker.activate();
    expect(worker.cached().toSorted()).toEqual(frame());
    expect([...caches.keys()]).toEqual([name]);
  });
});

describe("app.licenses.08: the licences with no connection", () => {
  beforeAll(built, BUILD_MS);

  test("app.licenses.08: an install keeps nothing of the notices, and a device that asked for them once has them when the server fails and with no connection", async () => {
    const path = `/${NOTICES_FILE}`;
    const worker = await startWorker(dist);
    await worker.install();
    await worker.activate();
    expect(worker.cached()).not.toContain(path);

    await worker.request(path);
    // asked again, the server is: a new build's file is not hidden behind the kept one
    const asked = worker.asked.length;
    await worker.request(path);
    expect(worker.asked.slice(asked).map((url) => new URL(url).pathname)).toEqual([path]);

    const kept = builtFile(NOTICES_FILE).toString("utf8");
    const read = async (): Promise<string> => (await worker.request(path)).response.text();
    // a failure of the server and a page in the file's place give the kept ones, and do not take their place
    for (const answer of [
      () => Response.json({ ok: false }, { status: 503 }),
      () => new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } }),
    ]) {
      worker.answers(path, answer);
      expect(await read()).toBe(kept);
    }
    worker.online(false);
    expect(await read()).toBe(kept);
  });
});

/**
 * Why app.pwa.01..07 never saw that the worker was not registered: they read the build's files (its manifest, its page, its
 * `sw.js`, and `sw.js` run in a stand-in for a worker's scope) and never opened the build in a browser, so "the file is
 * served" stood in for "the browser has installed it"; nothing asked who calls `serviceWorker.register`.
 */
describe("app.pwa.09: the build registers its service worker", () => {
  beforeAll(built, BUILD_MS);

  test("app.pwa.09: the page's script asks the browser to register the build's sw.js and looks for a new build itself, and a new worker takes over only when the page tells it to", async () => {
    const page = builtFile("index.html").toString("utf8");
    const entry = /<script[^>]*type="module"[^>]*src="\/([^"]+)"/.exec(page)?.[1] ?? "";
    expect(entry).toMatch(/^assets\/.+\.js$/);
    // the registration is in a file the entry loads (the sign-out asks for it too, so the build shares it): the scripts the build made
    const script = readdirSync(join(dist, "assets"))
      .filter((name) => name.endsWith(".js"))
      .map((name) => builtFile(join("assets", name)).toString("utf8"))
      .join("\n");
    // the build asks the browser to register the worker file the build made, at the scope of the app
    expect(script).toMatch(/serviceWorker\.register\([`"']\/sw\.js[`"'],\{scope:[`"']\/[`"']\}\)/);
    expect(readdirSync(dist)).toContain("sw.js");

    // a new build waits: the worker takes over only by a message and does not claim the open pages ...
    const worker = await startWorker(dist);
    await worker.install();
    await worker.activate();
    expect(worker.skipped()).toBe(0);
    worker.message({ type: "SKIP_WAITING" });
    expect(worker.skipped()).toBe(1);
    expect(worker.claimed()).toBe(0);
    // ... and the page is the one that sends it (D82): it looks for the build (`update()`) and tells the one that waits
    expect(script).toContain("SKIP_WAITING");
    expect(script).toMatch(/\.update\(\)/);
  });
});

describe("app.pwa.08: a month that cannot be read with no connection", () => {
  test("app.pwa.08: the reason and 다시 시도 are shown, and the copy of another person's reads is never used", () => {
    const month = monthOf(todayOf());
    const words = wordsOf(
      screenOf(
        createElement(MonthView, {
          month,
          openDay: undefined,
          onSelectDay: () => {},
        }),
        monthWorld(month, { failing: ["items"] }),
      ),
    );
    expect(words).toContain(m.calendar_load_title());
    expect(words).toContain(m.common_retry());
    const meta = { owner: "usr_a", version: CACHE_VERSION, openedAt: Date.now() };
    expect(verdictOf({ meta, viewer: "usr_a", now: Date.now(), waiting: false })).toBe("restore");
    expect(verdictOf({ meta, viewer: "usr_b", now: Date.now(), waiting: false })).toBe("drop");
  });
});
