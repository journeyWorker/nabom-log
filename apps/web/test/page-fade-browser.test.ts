/**
 * The fades of a page transition start once the new screen's first picture is out (D137), in a real Chrome over the mock
 * server (`support/day-lab.ts`). The first frames of a new screen are its longest: here the main thread is held in one of
 * them, and none of either fade may have gone by when it comes back. Whatever ends the wait early (the transition skipped,
 * another move, a page that is hidden, an update that fails), the new screen is left whole.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.closeTabs();
});
afterAll(async () => {
  await lab?.quit();
});

/** One frame of the new screen: how far each fade has come (ms; null: it is not there) and how much of the screen shows. */
interface Frame {
  readonly entering: number | null;
  readonly leaving: number | null;
  readonly opacity: number;
}

/**
 * From before the app's own scripts: notes each frame of the last page transition from its update on in `window.__frames`,
 * and calls `window.__at(frame, transition)` in it, the first being 1. `window.__fails` makes an update fail once it has
 * drawn the new screen.
 */
const NOTES_FRAMES = `(() => {
  window.__at = () => {};
  const start = Document.prototype.startViewTransition;
  Document.prototype.startViewTransition = function (asked) {
    const frames = (window.__frames = []);
    const page = document.getElementById("root");
    const frame = () => {
      const fades = document.getAnimations();
      const time = (name, of) => fades.find((each) => each.animationName === name && of(each.effect))?.currentTime ?? null;
      frames.push({
        entering: time("nabom-page-in", (effect) => effect.target === page && !effect.pseudoElement),
        leaving: time("nabom-page-out", (effect) => effect.pseudoElement === "::view-transition-old(root)"),
        opacity: Number(getComputedStyle(page).opacity),
      });
      window.__at(frames.length, made);
      if (window.__frames === frames && document.documentElement.matches(":active-view-transition")) requestAnimationFrame(frame);
    };
    const made = start.call(this, {
      ...asked,
      update: async () => {
        await asked.update();
        requestAnimationFrame(frame);
        if (window.__fails) throw new Error("the update failed");
      },
    });
    return made;
  };
})()`;

const STILL = `!document.documentElement.matches(":active-view-transition")`;
const HELD = `document.documentElement.hasAttribute("data-page-held")`;
const busy = (ms: number): string =>
  `{ const until = performance.now() + ${ms}; while (performance.now() < until); }`;
const goTo = (path: string): string => `document.querySelector('nav a[href="${path}"]').click()`;

const openDay = async (): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(
    "/day",
    390,
    844,
    `document.querySelector("main:not([aria-busy])") !== null && document.querySelector('nav:not([inert]) a[href="/growth"]') !== null`,
    NOTES_FRAMES,
  );
  await untilTrue(tab, STILL);
  return tab;
};

/** The screen at `path` is whole, with no transition over it and no wait left. */
const standsWhole = async (tab: Tab, path: string): Promise<void> => {
  await untilTrue(tab, `location.pathname === "${path}" && ${STILL} && !${HELD}`);
  expect(await tab.evaluate("getComputedStyle(document.getElementById('root')).opacity")).toBe("1");
};

describe("the fades of a page start with the new screen's first picture", () => {
  test.each([
    { long: 1, reduceMotion: false },
    { long: 2, reduceMotion: false },
    { long: 2, reduceMotion: true },
  ])(
    "none of them has gone by after a long frame $long (reduced: $reduceMotion)",
    async ({ long, reduceMotion }) => {
      const tab = await openDay();
      await tab.media({ reduceMotion });
      await tab.evaluate(
        `(() => { window.__at = (frame) => { if (frame === ${long}) ${busy(150)} }; ${goTo("/growth")}; })()`,
      );
      await standsWhole(tab, "/growth");
      const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__frames");
      const said = JSON.stringify(frames);
      expect(frames[long], said).toEqual({ entering: 0, leaving: 0, opacity: 0 });
      // both go together: the screen before does not fade alone, over bare paper
      const both = frames.filter(({ entering, leaving }) => entering !== null && leaving !== null);
      const [enters, leaves] = reduceMotion ? [150, 100] : [200, 150];
      for (const { entering, leaving } of both)
        expect(Math.min(entering as number, leaves), said).toBeCloseTo(leaving as number, 0);
      const midway = both.filter(
        ({ entering, leaving, opacity }) =>
          (entering as number) > 0 &&
          (entering as number) < enters &&
          (leaving as number) > 0 &&
          (leaving as number) < leaves &&
          opacity > 0 &&
          opacity < 1,
      );
      expect(midway.length, said).toBeGreaterThan(1);
    },
    120_000,
  );
});

describe("a wait for the first picture that ends early leaves the new screen whole", () => {
  test("the transition is skipped", async () => {
    const tab = await openDay();
    await tab.evaluate(
      `(() => { window.__at = (frame, made) => { if (frame === 1) { window.__held = ${HELD}; made.skipTransition(); } }; ${goTo("/growth")}; })()`,
    );
    await standsWhole(tab, "/growth");
    expect(await tab.evaluate("window.__held")).toBe(true);
  }, 120_000);

  test("another move is made", async () => {
    const tab = await openDay();
    await tab.evaluate(
      `(() => { window.__at = (frame) => { if (frame === 1 && window.__held === undefined) { window.__held = ${HELD}; ${goTo("/calendar")}; } }; ${goTo("/growth")}; })()`,
    );
    await standsWhole(tab, "/calendar");
    expect(await tab.evaluate("window.__held")).toBe(true);
  }, 120_000);

  test("the update fails", async () => {
    const tab = await openDay();
    await tab.evaluate(`(() => { window.__fails = true; ${goTo("/growth")}; })()`);
    await standsWhole(tab, "/growth");
  }, 120_000);

  test("the page is hidden, and shown again", async () => {
    const tab = await openDay();
    const other = await openDay();
    await tab.show();
    await untilTrue(tab, "document.visibilityState === 'visible'");
    // the first frame lasts until the other tab is in front
    await tab.evaluate(
      `(() => {
        document.addEventListener("visibilitychange", () => { window.__held ??= ${HELD}; });
        window.__at = (frame) => { if (frame === 1) ${busy(1500)} };
        ${goTo("/growth")};
      })()`,
    );
    await other.show();
    await untilTrue(tab, `document.visibilityState === "hidden" && ${STILL}`);
    expect(await tab.evaluate("window.__held")).toBe(true);
    expect(await tab.evaluate("getComputedStyle(document.getElementById('root')).opacity")).toBe(
      "1",
    );
    await tab.show();
    await standsWhole(tab, "/growth");
  }, 180_000);
});
