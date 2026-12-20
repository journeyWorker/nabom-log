/**
 * The app's open frame and the screen that replaces it, in a real Chrome over the mock server (`support/day-lab.ts`): on a
 * device that knows the person the frame draws the screen's head, the tabs and (from 600px) its dialog, and the screen's
 * body fades into the empty body once (D143). The fade was gone from the day for a selector that did not reach its body
 * (J-5 of the design review of #118); a tab dialog first drawn at its head's height jumped to its own in one frame
 * (J119-1). jsdom has no layout or animation: the frames are read here.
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
  /** The least opacity, seen, of the screen's body (`data-arrive`), of its head and of the tabs. */
  readonly body: number | null;
  readonly head: number | null;
  readonly tabs: number | null;
  /** The tab dialog's top and height, and its title's top. */
  readonly panel: readonly [number, number] | null;
  readonly title: number | null;
}

/** Runs before the app's script at every opening of the tab: what each frame of the first two seconds shows. */
const FRAMES = `(() => {
  const start = performance.now();
  const frames = (window.__frames = []);
  const seen = (element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0; };
  const opacity = (element) => { let value = 1; for (let at = element; at !== null; at = at.parentElement) value *= Number(getComputedStyle(at).opacity); return value; };
  const least = (selector) => { const all = [...document.querySelectorAll(selector)].filter(seen); return all.length === 0 ? null : Math.min(...all.map(opacity)); };
  const look = () => {
    const panel = [...document.querySelectorAll("[class*='two:w-[560px]']")].find(seen);
    const title = document.querySelector("h1");
    frames.push({
      frame: document.querySelector("main[aria-busy]") !== null,
      body: least("[data-arrive]"),
      head: least("[data-slot=app-bar]"),
      tabs: least("nav"),
      panel: panel === undefined ? null : [panel.getBoundingClientRect().top, panel.getBoundingClientRect().height],
      title: title === null ? null : title.getBoundingClientRect().top,
    });
    if (performance.now() - start < 2000) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

/** The frames of opening `path` again on a device that now knows the person (`ready`: the screen is drawn). */
const reopen = async (tab: Tab): Promise<ReadonlyArray<Frame>> => {
  await tab.reload();
  await new Promise((resolve) => setTimeout(resolve, 2500));
  return tab.evaluate<ReadonlyArray<Frame>>("window.__frames");
};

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

describe("the open frame's empty body", () => {
  test("the screen's body fades into it on the day, the settings, the growth, the album and 할 일; the head and the tabs stand", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    for (const [path, ready] of Object.entries(READY)) {
      const tab = await lab.openWhen(path, 390, 844, ready);
      // what is read is kept on the device, and the person with it
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await tab.beforeLoad(FRAMES);
      const frames = await reopen(tab);
      const first = frames.findIndex((each) => !each.frame && each.body !== null);
      expect(first, `${path}: the frame, then the screen`).toBeGreaterThan(0);
      // the body comes in from nothing, and is whole
      expect(frames[first]?.body ?? 1, path).toBeLessThan(0.6);
      expect(frames.at(-1)?.body, path).toBe(1);
      // the head and the tabs the frame drew are whole in every frame
      for (const each of frames) {
        if (each.head !== null) expect(each.head, `${path}: head`).toBe(1);
        if (each.tabs !== null) expect(each.tabs, `${path}: tabs`).toBe(1);
      }
      await tab.close();
    }
  }, 300_000);
});

describe("the tab dialog of the open frame at 1280×800", () => {
  test("the settings' dialog opens from the frame's floor to its own height the first time, and stands at its own height the next; its top and title never move", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    // the device comes to know the person on the day, and has not shown the settings' dialog
    const tab = await lab.openWhen("/day", 1280, 800, READY["/day"] ?? "true");
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await tab.beforeLoad(FRAMES);
    await tab.goto(`${new URL(await tab.address()).origin}/settings`);
    await untilTrue(tab, READY["/settings"] ?? "true");
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const first = (await tab.evaluate<ReadonlyArray<Frame>>("window.__frames")).filter(
      (each) => each.panel !== null,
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
