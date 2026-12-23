/**
 * The app's open frame and the screen that replaces it, in a real Chrome over the mock server (`support/day-lab.ts`): on a
 * device that knows the person the frame draws the screen's head, the tabs and (from 600px) its dialog, and the screen's
 * body fades into the empty body once (D143). The fade was gone from the day for a selector that did not reach its body
 * (J-5 of the design review of #118); a tab dialog first drawn at its head's height jumped to its own in one frame
 * (J119-1). On a device that does not know the person the bare paper stands instead, and the whole screen fades in over
 * it (J-7 of the motion review: it came in one frame). jsdom has no layout or animation: the frames are read here.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

interface Frame {
  /** The open frame stands (its `main` waits). */
  readonly frame: boolean;
  /** The bare paper stands: the empty body with no tabs. */
  readonly bare: boolean;
  /** The least opacity, seen, of the screen's body (`data-arrive`), of its head and of the tabs. */
  readonly body: number | null;
  readonly head: number | null;
  readonly tabs: number | null;
  /** The tab dialog's top and height, and its title's top. */
  readonly panel: readonly [number, number] | null;
  readonly title: number | null;
  /** How long the body's fade runs (ms), while one runs. */
  readonly fade: number | null;
}

/**
 * Runs before the app's script at every opening of the tab: what each frame shows, until the screen has come and has
 * stood still for 20 frames (no frame, no fade running, nothing that changed): then `__framesDone`.
 */
const FRAMES = `(() => {
  const frames = (window.__frames = []);
  const key = (each) => JSON.stringify([each.frame, each.body, each.head, each.tabs, each.panel, each.title, each.fade]);
  let still = 0;
  const seen = (element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0; };
  const opacity = (element) => { let value = 1; for (let at = element; at !== null; at = at.parentElement) value *= Number(getComputedStyle(at).opacity); return value; };
  const least = (selector) => { const all = [...document.querySelectorAll(selector)].filter(seen); return all.length === 0 ? null : Math.min(...all.map(opacity)); };
  const look = () => {
    const panel = [...document.querySelectorAll("[class*='two:w-[560px]']")].find(seen);
    const title = document.querySelector("h1");
    frames.push({
      frame: document.querySelector("main[aria-busy]") !== null,
      bare: document.querySelector("[data-slot=pending-body]") !== null && document.querySelector("nav") === null,
      body: least("[data-arrive]"),
      head: least("[data-slot=app-bar]"),
      tabs: least("nav"),
      panel: panel === undefined ? null : [panel.getBoundingClientRect().top, panel.getBoundingClientRect().height],
      title: title === null ? null : title.getBoundingClientRect().top,
      fade: document.getAnimations().find((each) => each.animationName === "nabom-arrive")?.effect.getComputedTiming().duration ?? null,
    });
    const now = frames.at(-1);
    const before = frames.at(-2);
    still = !now.frame && now.body !== null && now.fade === null && before !== undefined && key(before) === key(now) ? still + 1 : 0;
    if (still >= 20) window.__framesDone = true;
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

/** The frames of an opening of the tab, once the screen has come and stands still (`FRAMES`). */
const framesOf = async (tab: Tab): Promise<ReadonlyArray<Frame>> => {
  await untilTrue(tab, "window.__framesDone === true", 60_000);
  return tab.evaluate<ReadonlyArray<Frame>>("window.__frames");
};

/** The frames of opening the tab's address again on a device that now knows the person. */
const reopen = async (tab: Tab): Promise<ReadonlyArray<Frame>> => {
  await tab.reload();
  return framesOf(tab);
};

/** The device keeps who is signed in (`nabom.lastViewer`): the next opening draws that person's frame. */
const KNOWN = "localStorage.getItem('nabom.lastViewer') !== null";

/** What each screen has once it is drawn. */
const READY: Readonly<Record<string, string>> = {
  "/day":
    "document.querySelectorAll('[data-slot=day-scroll] li, [data-slot=band-rows] > *').length >= 3",
  "/settings": "document.querySelectorAll('main a').length > 3",
  "/growth":
    "document.querySelector('main h1') !== null && document.querySelector('[data-arrive]') !== null",
  "/album": "document.querySelector('[data-slot=album-photo-add]') !== null",
  "/someday":
    "document.querySelectorAll('[data-slot=someday-rows] [data-slot=row-grip]').length > 0",
};

/** A base text of 32px, 200%, chosen before the app draws: the script runs before the document has its root. */
const DOUBLE =
  "new MutationObserver((_, watch) => { if (document.documentElement === null) return; document.documentElement.style.fontSize = '32px'; watch.disconnect(); }).observe(document, { childList: true });";

/** The head's height in every frame of an opening, and whether the open frame stood then; `__headsDone` once the screen has stood for 20 frames. */
const HEADS = `(() => {
  const heads = (window.__heads = []);
  let still = 0;
  const look = () => {
    const waits = document.querySelector("main[aria-busy]") !== null;
    const head = document.querySelector("[data-slot=app-bar]")?.getBoundingClientRect().height ?? 0;
    if (head > 0) heads.push([waits, head]);
    still = head > 0 && !waits ? still + 1 : 0;
    if (still >= 20) window.__headsDone = true;
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

test("the calendar's head is as tall in the first frame as on the screen, in text of 200% at 360px", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(
    "/calendar",
    360,
    778,
    "document.querySelector(\"[role=group][aria-label$='캘린더']\") !== null",
    DOUBLE,
  );
  await untilTrue(tab, KNOWN);
  await tab.beforeLoad(HEADS);
  await tab.reload();
  await untilTrue(tab, "window.__headsDone === true", 60_000);
  const heads = await tab.evaluate<ReadonlyArray<readonly [boolean, number]>>("window.__heads");
  expect(await tab.evaluate("getComputedStyle(document.documentElement).fontSize")).toBe("32px");
  expect(heads.some(([waits]) => waits)).toBe(true);
  expect(new Set(heads.map(([, height]) => height)).size, JSON.stringify(heads)).toBe(1);
  await tab.close();
}, 180_000);

describe("the open frame's empty body", () => {
  test("the screen's body fades into it on the day, the settings, the growth, the album and 할 일; the head and the tabs stand", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    for (const [path, ready] of Object.entries(READY)) {
      const tab = await lab.openWhen(path, 390, 844, ready);
      await untilTrue(tab, KNOWN);
      await tab.beforeLoad(FRAMES);
      const frames = await reopen(tab);
      const first = frames.findIndex((each) => !each.frame && each.body !== null);
      expect(first, `${path}: the frame, then the screen`).toBeGreaterThan(0);
      // the body comes in from nothing, and is whole
      expect(frames[first]?.body ?? 1, path).toBeLessThan(0.6);
      expect(frames.at(-1)?.body, path).toBe(1);
      // as a new screen fades in (D137)
      expect(frames.find((each) => each.fade !== null)?.fade, path).toBe(200);
      // the head and the tabs the frame drew are whole in every frame
      for (const each of frames) {
        if (each.head !== null) expect(each.head, `${path}: head`).toBe(1);
        if (each.tabs !== null) expect(each.tabs, `${path}: tabs`).toBe(1);
      }
      await tab.close();
    }
  }, 300_000);

  test("with reduced motion the body still fades in, over 150 ms", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openWhen("/settings", 390, 844, READY["/settings"] ?? "true");
    await tab.media({ reduceMotion: true });
    await untilTrue(tab, KNOWN);
    await tab.beforeLoad(FRAMES);
    const frames = await reopen(tab);
    const first = frames.findIndex((each) => !each.frame && each.body !== null);
    expect(frames[first]?.body ?? 1).toBeLessThan(0.6);
    expect(frames.find((each) => each.fade !== null)?.fade).toBe(150);
    await tab.close();
  }, 120_000);
});

describe("a device that does not know the person (the first opening after a sign-in)", () => {
  test.each([
    ["as the device moves", false, 200],
    ["with reduced motion", true, 150],
  ])(
    "J-7: %s, the bare paper gives way to a screen that comes in from faint, its head, tabs and body together",
    async (_, reduceMotion, length) => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      // a file of the app that runs none of it: the device has not met the person when the app is opened next
      const tab = await lab.openWhen("/icons/icon-192.png", 390, 844, "true");
      await tab.media({ reduceMotion });
      await tab.beforeLoad(FRAMES);
      await tab.goto(`${new URL(await tab.address()).origin}/day`);
      const frames = await framesOf(tab);
      expect(frames.some((each) => each.bare)).toBe(true);
      const first = frames.findIndex((each) => !each.frame && each.body !== null);
      // no frame of a screen stood before it: all of it was new
      expect(frames.slice(0, first).every((each) => each.head === null && each.tabs === null)).toBe(
        true,
      );
      for (const part of ["head", "tabs", "body"] as const) {
        expect(frames[first]?.[part] ?? 1, part).toBeLessThan(0.6);
        expect(frames.at(-1)?.[part], part).toBe(1);
      }
      expect(frames.find((each) => each.fade !== null)?.fade).toBe(length);
      await tab.close();
    },
    180_000,
  );
});

describe("the tab dialog of the open frame at 1280×800", () => {
  test("the settings' dialog opens from the frame's floor to its own height the first time, and stands at its own height the next; its top and title never move", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    // the device comes to know the person on the day, and has not shown the settings' dialog
    const tab = await lab.openWhen("/day", 1280, 800, READY["/day"] ?? "true");
    await untilTrue(tab, KNOWN);
    await tab.beforeLoad(FRAMES);
    await tab.goto(`${new URL(await tab.address()).origin}/settings`);
    await untilTrue(tab, READY["/settings"] ?? "true");
    const first = (await framesOf(tab)).filter((each) => each.panel !== null);
    // the height the dialog stood at is kept on the device before it is opened again
    await untilTrue(
      tab,
      `JSON.parse(localStorage.getItem("nabom.dialog-heights.v1") ?? "{}")["/settings"] === Math.round(${first.at(-1)?.panel?.[1] ?? -1})`,
    );
    const reopened = (await reopen(tab)).filter((each) => each.panel !== null);
    for (const frames of [first, reopened]) {
      expect(new Set(frames.map((each) => each.panel?.[0])).size).toBe(1);
      expect(new Set(frames.map((each) => each.title)).size).toBe(1);
    }
    const heights = first.map((each) => each.panel?.[1] ?? 0);
    const floor = heights[0] ?? 0;
    const own = heights.at(-1) ?? 0;
    // the frame stood at the floor, half the window; the dialog's own height is taller
    expect(floor).toBe(400);
    expect(own).toBeGreaterThan(floor);
    // it went there through heights between, not in one frame
    expect(heights.filter((height) => height > floor && height < own).length).toBeGreaterThan(2);
    // opened again, the frame stood at the height the dialog had: nothing moves
    expect(new Set(reopened.map((each) => each.panel?.[1]))).toEqual(new Set([own]));
    await tab.close();
  }, 180_000);
});

test("a script that is to run before the page and throws fails the test that asked for it (#155)", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen("/settings", 390, 844, READY["/settings"] ?? "true");
  // the document has no root element yet: a text size set this way was never on, and its test was green
  await tab.beforeLoad("document.documentElement.style.fontSize = '24px';");
  await expect(tab.reload()).rejects.toThrow("a script of beforeLoad threw");
  await tab.close();
}, 60_000);
