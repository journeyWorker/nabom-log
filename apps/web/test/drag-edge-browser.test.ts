/**
 * A row of the 할 일 list carried to the bottom edge of the place column's hours, with a real finger (touch events of a real
 * Chrome at the width of a tablet): what jsdom cannot say, since it has no layout and no frames. One stay at the edge moves the
 * hours one hour (56px) and no more, and a finger that is lifted stops them at once.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** A real stay of the finger: the edge's dwell and speed are of the real clock and of real frames, which fake timers cannot give. */
const wait = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

describe("app.place.11: a row carried to the bottom edge of the hours", () => {
  test("app.place.11: a stay of two seconds at the edge moves the hours one hour at most, and a lifted finger stops them", async () => {
    const tab = await lab!.openSomeday(1280, 800);
    // the hours open at the time of now, which at the foot of the day (from one in the morning) leaves nothing below to move to: the test starts from the top, whatever the time
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
    const grip = await tab.evaluate<{ x: number; y: number }>(
      `(() => { const handle = document.querySelector("[data-slot=someday-rows] [data-slot=row-grip]"); /* the grip is a handle for a finger, not a button: it has no name. 언젠가 is under the days that are coming: its first handle may be below the first screen */ handle.scrollIntoView({ block: "center" }); const box = handle.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
    );
    const edge = await tab.evaluate<{ x: number; top: number; bottom: number }>(
      `(() => { const box = document.querySelector("[data-slot=day-scroll]").getBoundingClientRect(); return { x: box.left + box.width / 2, top: box.top, bottom: box.bottom }; })()`,
    );
    const scrollTop = (): Promise<number> =>
      tab.evaluate<number>(`document.querySelector("[data-slot=day-scroll]").scrollTop`);
    // the finger takes the handle and goes to the middle of the hours, then to 20px over the bottom of them
    await tab.touch("touchStart", grip.x, grip.y);
    await wait(50);
    const middle = (edge.top + edge.bottom) / 2;
    for (let step = 1; step <= 10; step += 1) {
      await tab.touch(
        "touchMove",
        grip.x + ((edge.x - grip.x) * step) / 10,
        grip.y + ((middle - grip.y) * step) / 10,
      );
      await wait(16);
    }
    await wait(400);
    const rested = await scrollTop();
    expect(rested).toBe(await scrollTop());
    for (let step = 1; step <= 5; step += 1) {
      await tab.touch("touchMove", edge.x, middle + ((edge.bottom - 20 - middle) * step) / 5);
      await wait(16);
    }
    // the finger stays: a touch panel sends it again now and then
    for (let again = 0; again < 20; again += 1) {
      await tab.touch("touchMove", edge.x, edge.bottom - 20);
      await wait(100);
    }
    const stayed = (await scrollTop()) - rested;
    expect(stayed).toBeGreaterThan(0);
    expect(stayed).toBeLessThanOrEqual(60);
    // lifted, the hours stand still
    await tab.touch("touchEnd", edge.x, edge.bottom - 20);
    await wait(100);
    const lifted = await scrollTop();
    await wait(600);
    expect(await scrollTop()).toBe(lifted);
  }, 60_000);
});
