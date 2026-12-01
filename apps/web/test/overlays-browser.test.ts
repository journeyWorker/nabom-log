/**
 * What floats over a screen, in a real browser (avara-redesign F1, F2, F3, F11): the bottom sheet on Radix `Dialog` and
 * `motion`'s drag, the question on Radix `AlertDialog`, and the toasts. The page is `appbar-probe/overlays.tsx` on the
 * app's own style sheet; a key, a press of the mouse and a finger are the ones the browser gets from a device (CDP).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, untilTrue, type AppBarLab } from "./support/appbar-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: AppBarLab | undefined;
beforeAll(async () => {
  lab = await openAppBarLab();
}, 60_000);
afterAll(async () => {
  await lab?.quit();
});

const needLab = (): AppBarLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

/** The window of the lab: 412 wide (a Galaxy) and 360 tall. */
const WIDTH = 412;
const HEIGHT = 360;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly bottom: number;
}

const SHEET = `document.querySelector("[role=dialog]")`;
const BODY = `${SHEET}.querySelector(".overflow-y-auto")`;

const boxOf = (tab: Tab, element: string): Promise<Box> =>
  tab.evaluate<Box>(
    `(() => { const r = (${element}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom }; })()`,
  );

/** The button whose words are `name`. */
const BUTTON = (name: string): string =>
  `[...document.querySelectorAll("button")].find((each) => each.textContent === "${name}")`;

/** A press of the mouse on the middle of the button named `name`, as a person makes it (it takes the focus). */
const press = async (tab: Tab, name: string): Promise<void> => {
  const box = await boxOf(tab, BUTTON(name));
  await tab.click(box.x + box.width / 2, box.y + box.height / 2);
};

/** The sheet is open and has come all the way up: its foot within the half pixel the tests measure to, not 1px short of it on its last frames. */
const sheetIsUp = (tab: Tab): Promise<boolean> =>
  untilTrue(
    tab,
    `${SHEET} !== null && Math.abs(${SHEET}.getBoundingClientRect().bottom - innerHeight) < 0.5`,
  );

const sheetIsGone = (tab: Tab): Promise<boolean> => untilTrue(tab, `${SHEET} === null`);

/** Real time, on purpose: a finger moves at the pace of frames, and a press that must change nothing is given time to. */
const pause = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

/** A finger from `x`, `fromY` to `toY` in `steps` moves of 16ms, then lifted. */
const swipe = async (tab: Tab, x: number, fromY: number, toY: number, steps = 8): Promise<void> => {
  await tab.touch("touchStart", x, fromY);
  for (let step = 1; step <= steps; step += 1) {
    await tab.touch("touchMove", x, fromY + ((toY - fromY) * step) / steps);
    await pause(16);
  }
  await tab.touch("touchEnd", x, toY);
};

describe("app.design.60: the focus is held in an open sheet and goes back to what opened it", () => {
  test("app.design.60: Tab goes round inside 미루기's sheet, never to the rows behind, and Esc puts the focus back on 미루기", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "미루기");
    await sheetIsUp(tab);
    expect(await tab.evaluate<boolean>(`${SHEET}.contains(document.activeElement)`)).toBe(true);
    for (let step = 0; step < 6; step += 1) {
      await tab.key("Tab");
      expect(await tab.evaluate<boolean>(`${SHEET}.contains(document.activeElement)`)).toBe(true);
      expect(
        await tab.evaluate<boolean>(`document.activeElement?.hasAttribute("data-behind") === true`),
      ).toBe(false);
    }
    await tab.key("Escape");
    await sheetIsGone(tab);
    expect(await tab.evaluate<string>(`document.activeElement?.textContent ?? ""`)).toBe("미루기");
  }, 30_000);
});

describe("app.design.61: the question stays until it is answered, and under 600px a sheet is a sheet", () => {
  test("app.design.61: a press on the scrim of 지우기's question leaves the question open", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "지우기");
    await untilTrue(tab, `document.querySelector("[role=alertdialog]") !== null`);
    await tab.click(8, 8);
    await pause(400);
    expect(
      await tab.evaluate<boolean>(`document.querySelector("[role=alertdialog]") !== null`),
    ).toBe(true);
    await press(tab, "취소");
    await untilTrue(tab, `document.querySelector("[role=alertdialog]") === null`);
  }, 30_000);

  test("app.design.61: at 412px the sheet stands on the foot of the window from edge to edge, not as a small window", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "미루기");
    await sheetIsUp(tab);
    const sheet = await boxOf(tab, SHEET);
    expect(sheet.x).toBeCloseTo(0, 0);
    expect(sheet.width).toBeCloseTo(WIDTH, 0);
    expect(sheet.bottom).toBeCloseTo(HEIGHT, 0);
  }, 30_000);
});

describe("app.design.62: a sheet follows the finger down and closes past half its height", () => {
  test("app.design.62: dragged down by its handle past half its height it closes; a short drag puts it back where it was", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "미루기");
    await sheetIsUp(tab);
    const sheet = await boxOf(tab, SHEET);
    const handle = sheet.y + 22;
    // a short drag: the sheet follows the finger, then springs back
    await tab.touch("touchStart", WIDTH / 2, handle);
    for (let step = 1; step <= 4; step += 1) {
      await tab.touch("touchMove", WIDTH / 2, handle + step * 10);
      await pause(16);
    }
    const followed = await boxOf(tab, SHEET);
    expect(followed.y - sheet.y).toBeGreaterThan(20);
    await tab.touch("touchEnd", WIDTH / 2, handle + 40);
    expect(await sheetIsUp(tab)).toBe(true);
    // past half of its height: it goes
    await swipe(tab, WIDTH / 2, handle, handle + sheet.height * 0.7);
    expect(await sheetIsGone(tab)).toBe(true);
  }, 30_000);
});

describe("app.design.63: a drag on a body that is scrolled down scrolls the body, not the sheet", () => {
  test("app.design.63: on the long sheet scrolled 200px down, a finger drawn down scrolls the body back and the sheet stays where it is", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "긴 시트");
    await sheetIsUp(tab);
    await tab.evaluate(`${BODY}.scrollTop = 200`);
    const sheet = await boxOf(tab, SHEET);
    const middle = sheet.y + sheet.height / 2;
    await swipe(tab, WIDTH / 2, middle, middle + 120);
    expect(await untilTrue(tab, `${BODY}.scrollTop < 200`)).toBe(true);
    const after = await boxOf(tab, SHEET);
    expect(after.bottom).toBeCloseTo(HEIGHT, 0);
    expect(await tab.evaluate<boolean>(`${SHEET} !== null`)).toBe(true);
  }, 30_000);

  test("app.design.63: on a sheet whose body is at its top, a finger drawn down on a scroller inside it (the calendar of 날짜 고르기) that is scrolled down scrolls that scroller back and the sheet stays; with the scroller at its top the same finger takes the sheet down", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "달력 시트");
    await sheetIsUp(tab);
    const INNER = `${SHEET}.querySelector("[data-inner]")`;
    await tab.evaluate(`${INNER}.scrollTop = 200`);
    expect(await tab.evaluate<number>(`${BODY}.scrollTop`)).toBe(0);
    const inner = await boxOf(tab, INNER);
    const top = Math.max(inner.y, 0) + 8;
    await swipe(tab, WIDTH / 2, top, top + 100);
    expect(await untilTrue(tab, `${INNER}.scrollTop < 200`)).toBe(true);
    expect((await boxOf(tab, SHEET)).bottom).toBeCloseTo(HEIGHT, 0);
    expect(await tab.evaluate<boolean>(`${SHEET} !== null`)).toBe(true);
    // at its top (the earliest month), the finger drawn down is the sheet's: the sheet follows it
    await tab.evaluate(`${INNER}.scrollTop = 0`);
    const before = await boxOf(tab, SHEET);
    await tab.touch("touchStart", WIDTH / 2, top);
    for (let step = 1; step <= 4; step += 1) {
      await tab.touch("touchMove", WIDTH / 2, top + step * 10);
      await pause(16);
    }
    expect((await boxOf(tab, SHEET)).y - before.y).toBeGreaterThan(20);
    expect(await tab.evaluate<number>(`${INNER}.scrollTop`)).toBe(0);
    await tab.touch("touchEnd", WIDTH / 2, top + 40);
  }, 30_000);
});

describe("app.design.65: the undo of a toast is pressed over an open sheet", () => {
  test("app.design.65: 내일 in the sheet shows its toast on the sheet's upper edge, and its 되돌리기 undoes and leaves the sheet open", async () => {
    const tab = await needLab().open("overlays", WIDTH);
    await press(tab, "미루기");
    await sheetIsUp(tab);
    await press(tab, "내일");
    await untilTrue(
      tab,
      `getComputedStyle(document.querySelector("[role=status]") ?? document.body).opacity === "1" && document.querySelector("[role=status]") !== null`,
    );
    const sheet = await boxOf(tab, SHEET);
    const toast = await boxOf(tab, `document.querySelector("[role=status]")`);
    expect(toast.bottom).toBeLessThanOrEqual(sheet.y + 1);
    await press(tab, "되돌리기");
    await untilTrue(tab, `document.querySelector("[data-undone]").textContent === "1"`);
    expect(await tab.evaluate<boolean>(`${SHEET} !== null`)).toBe(true);
  }, 30_000);
});

/** Opens a sheet by a press in the page and reads where its foot is at each of the first `frames` frames. */
const FEET = (name: string, frames: number): string => `(async () => {
  ${BUTTON(name)}.click();
  const feet = [];
  for (let at = 0; at < ${frames}; at += 1) {
    await new Promise((done) => requestAnimationFrame(done));
    feet.push(${SHEET}?.getBoundingClientRect().bottom ?? -1);
  }
  return feet;
})()`;

describe("app.design.70: with reduced motion a sheet is in its place at once", () => {
  test("app.design.70: set to reduce motion, the sheet's foot is on the window's foot in the first frame after the press and every one after it, on a main thread four times slower too; without it the sheet is still coming up", async () => {
    const still = await needLab().open("overlays", WIDTH, true);
    const reduced = await still.evaluate<ReadonlyArray<number>>(FEET("미루기", 3));
    for (const foot of reduced) expect(foot).toBeCloseTo(HEIGHT, 0);
    /* a busy phone: the sheet was drawn a frame below the window when its 0s animation came late (app.design.70 failed 20 of 20 so) */
    const slow = await needLab().open("overlays", WIDTH, true);
    await slow.throttleCpu(4);
    const busy = await slow.evaluate<ReadonlyArray<number>>(FEET("미루기", 3));
    for (const foot of busy) expect(foot).toBeCloseTo(HEIGHT, 0);
    const moving = await needLab().open("overlays", WIDTH);
    const usual = await moving.evaluate<ReadonlyArray<number>>(FEET("미루기", 3));
    expect(usual[1]).toBeGreaterThan(HEIGHT + 1);
  }, 30_000);

  test("app.design.70: set to reduce motion, Esc takes the sheet away with no way down", async () => {
    const tab = await needLab().open("overlays", WIDTH, true);
    await press(tab, "미루기");
    await sheetIsUp(tab);
    await tab.key("Escape");
    const left = await tab.evaluate<ReadonlyArray<number>>(`(async () => {
      const feet = [];
      for (let at = 0; at < 3; at += 1) {
        await new Promise((done) => requestAnimationFrame(done));
        feet.push(${SHEET}?.getBoundingClientRect().bottom ?? -1);
      }
      return feet;
    })()`);
    expect(left.slice(1).every((foot) => foot === -1 || Math.abs(foot - HEIGHT) < 1)).toBe(true);
    expect(await sheetIsGone(tab)).toBe(true);
  }, 30_000);
});
