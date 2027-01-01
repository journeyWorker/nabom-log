/**
 * The fades of a page transition start once the new screen's first picture is out (D137), in a real Chrome over the mock
 * server (`support/day-lab.ts`). The first frames of a new screen are its longest: here the main thread is held in one of
 * them, and none of either fade may have gone by when it comes back. Whatever ends the wait early (the transition skipped,
 * another move, a page that is hidden, an update that fails), the new screen is left whole.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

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

/**
 * One frame of the new screen: how far each fade has come (ms; null: it is not there), how much of the screen shows, and
 * how far to the right of its place the body of a page is (px; null: the screen is no `PageShell`).
 */
interface Frame {
  readonly entering: number | null;
  readonly leaving: number | null;
  readonly opacity: number;
  readonly slide: number | null;
}

const SLIDE = `(() => {
  const body = document.querySelector("[data-scroll-restoration-id=page] [data-form-scope]");
  return body === null ? null : new DOMMatrix(getComputedStyle(body).transform).m41;
})()`;

/**
 * From before the app's own scripts: notes the last page transition in `window.__move` (the screen it drew, each frame
 * from its update on, whether it is over), and calls `window.__at(frame, transition)` in each frame, the first being 1.
 * `window.__fails` makes an update fail once it has drawn the new screen.
 */
const NOTES_FRAMES = `(() => {
  window.__at = () => {};
  const start = Document.prototype.startViewTransition;
  Document.prototype.startViewTransition = function (asked) {
    /* and where the body of a page stood as the move was asked for, before the screen's old picture is taken */
    const move = (window.__move = { frames: [], over: false, left: ${SLIDE} });
    const { frames } = move;
    const page = document.getElementById("root");
    const frame = () => {
      const fades = document.getAnimations();
      const time = (name, of) => fades.find((each) => each.animationName === name && of(each.effect))?.currentTime ?? null;
      frames.push({
        entering: time("nabom-page-in", (effect) => effect.target === page && !effect.pseudoElement),
        leaving: time("nabom-page-out", (effect) => effect.pseudoElement === "::view-transition-old(root)"),
        opacity: Number(getComputedStyle(page).opacity),
        slide: ${SLIDE},
      });
      window.__at(frames.length, made);
      if (!move.over && document.documentElement.matches(":active-view-transition")) requestAnimationFrame(frame);
    };
    const made = start.call(this, {
      ...asked,
      update: async () => {
        await asked.update();
        move.to = location.pathname;
        requestAnimationFrame(frame);
        if (window.__fails) throw new Error("the update failed");
      },
    });
    const over = () => { move.over = true; };
    made.finished.then(over, over);
    return made;
  };
})()`;

const STILL = `!document.documentElement.matches(":active-view-transition")`;
const HELD = `document.documentElement.hasAttribute("data-page-held")`;
const busy = (ms: number): string =>
  `{ const until = performance.now() + ${ms}; while (performance.now() < until); }`;
const goTo = (path: string): string => `document.querySelector('nav a[href="${path}"]').click()`;

const DOOR = `document.querySelector('[data-opener="face-spot"]')`;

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

/** The transition that drew `path` is over (the address says it before the transition starts), and the screen is whole. */
const standsWhole = async (tab: Tab, path: string): Promise<void> => {
  await untilTrue(
    tab,
    `window.__move?.to === "${path}" && window.__move.over && ${STILL} && !${HELD}`,
  );
  expect(await tab.evaluate("getComputedStyle(document.getElementById('root')).opacity")).toBe("1");
};

describe("the fades of a page start with the new screen's first picture", () => {
  test.each([false, true])(
    "none of them has gone by after a long second frame (reduced: %s)",
    async (reduceMotion) => {
      const tab = await openDay();
      await tab.media({ reduceMotion });
      await tab.evaluate(
        `(() => { window.__at = (frame) => { if (frame === 2) ${busy(150)} }; ${goTo("/growth")}; })()`,
      );
      await standsWhole(tab, "/growth");
      const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__move.frames");
      const said = JSON.stringify(frames);
      expect(frames[2], said).toEqual({ entering: 0, leaving: 0, opacity: 0, slide: null });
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

  test("the body of a page starts to slide in with them", async () => {
    const tab = await openDay();
    await untilTrue(tab, `${DOOR} !== null`);
    const review = `/day/${await todayIn(tab)}/review`;
    await tab.evaluate(
      `(() => { window.__at = (frame) => { if (frame === 2) ${busy(150)} }; ${DOOR}.click(); })()`,
    );
    await standsWhole(tab, review);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__move.frames");
    const said = JSON.stringify(frames);
    // the whole window away while the fades are held, and seen on its way once they go
    expect(frames[2], said).toEqual({ entering: 0, leaving: 0, opacity: 0, slide: 390 });
    const coming = frames.filter(
      ({ opacity, slide }) => opacity > 0 && slide !== null && slide > 0 && slide < 390,
    );
    expect(coming.length, said).toBeGreaterThan(0);
    await untilTrue(tab, `${SLIDE} === 0`);
  }, 120_000);
});

describe("a page that leaves is drawn until the screen before it is", () => {
  test("the way back is taken with the body a tenth of its width aside, not gone from under the head", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const body = `document.querySelector("[data-scroll-restoration-id=page] [data-form-scope]")`;
    const tab = await lab.openWhen(
      "/someday/write/schedule",
      390,
      844,
      `${SLIDE} === 0`,
      NOTES_FRAMES,
    );
    const width = await tab.evaluate<number>(`${body}.offsetWidth`);
    await tab.evaluate(
      `document.querySelector("[data-scroll-restoration-id=page] [data-slot=app-bar] button[aria-label='뒤로']").click()`,
    );
    await standsWhole(tab, "/someday");
    const left = await tab.evaluate<number>("window.__move.left");
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(width / 10 + 0.5);
  }, 120_000);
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

  test("the window changes its size before the transition is ready: the screen is whole and no error is left (#212)", async () => {
    const tab = await openDay();
    await tab.evaluate(
      `(() => {
        window.__unheard = [];
        addEventListener("unhandledrejection", ({ reason }) => window.__unheard.push(String(reason)));
        const drawn = Promise.withResolvers();
        const resized = Promise.withResolvers();
        window.__drawn = drawn.promise;
        window.__resized = resized.resolve;
        const start = document.startViewTransition;
        document.startViewTransition = function (asked) {
          return start.call(this, {
            ...asked,
            update: async () => {
              await asked.update();
              drawn.resolve();
              await resized.promise;
            },
          });
        };
        ${goTo("/growth")};
      })()`,
    );
    await tab.evaluate("window.__drawn");
    await tab.viewport(390, 600);
    // said from here: the page has no frame, and so no `resize` event, while its transition waits for the update
    await tab.evaluate("window.__resized()");
    await standsWhole(tab, "/growth");
    // it never ran: the screen before was not faded out. `ready` itself is not asked, which would hear its rejection
    const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__move.frames");
    expect(frames.filter(({ leaving }) => leaving !== null)).toEqual([]);
    expect(await tab.evaluate("window.__unheard")).toEqual([]);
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

  test.each([
    {
      ends: "the transition is skipped",
      by: "window.__at = (frame, made) => { if (frame === 1) made.skipTransition(); }",
    },
    { ends: "the update fails", by: "window.__fails = true" },
  ])(
    "$ends: the body of a page still comes to its place",
    async ({ by }) => {
      const tab = await openDay();
      await untilTrue(tab, `${DOOR} !== null`);
      const review = `/day/${await todayIn(tab)}/review`;
      await tab.evaluate(`(() => { ${by}; ${DOOR}.click(); })()`);
      await standsWhole(tab, review);
      await untilTrue(tab, `${SLIDE} === 0`);
    },
    120_000,
  );

  test("the page is hidden, and shown again", async () => {
    const tab = await openDay();
    const other = await openDay();
    await tab.show();
    await untilTrue(tab, "document.visibilityState === 'visible'");
    // from the first frame on nothing runs until the other tab is in front: the page is hidden before its third
    await tab.evaluate(
      `new Promise((begun) => {
        document.addEventListener("visibilitychange", () => { window.__held ??= ${HELD}; });
        window.__at = (frame) => {
          if (frame !== 1) return;
          begun();
          setTimeout(() => ${busy(1500)});
        };
        ${goTo("/growth")};
      })`,
    );
    await other.show();
    // asked by a timer: a hidden page has no frames for `untilTrue` to ask at
    await tab.evaluate(
      `new Promise((resolve) => {
        const ask = () => (document.visibilityState === "hidden" && window.__move.over ? resolve() : setTimeout(ask, 50));
        ask();
      })`,
    );
    expect(await tab.evaluate("window.__held")).toBe(true);
    expect(await tab.evaluate("getComputedStyle(document.getElementById('root')).opacity")).toBe(
      "1",
    );
    await tab.show();
    await standsWhole(tab, "/growth");
  }, 180_000);
});
