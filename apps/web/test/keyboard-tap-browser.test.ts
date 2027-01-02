/**
 * A press made while the soft keyboard is up, in a real Chrome over the mock server (QA 2026.12.04-2 P2-1): on a low
 * phone (411×655) with the day's writing line typed in, the first press on a day of the week strip only put the keyboard
 * away. The press lets the field go at once, and the window is still as low as the keyboard leaves it for a moment
 * after; what stepped aside for the keyboard (the tab bar, the app's head) must not come back in that moment under the
 * finger, or the press is let go of on something else and nothing is opened.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { centre, keep, LIST_READY, rest, wait } from "./support/list-order.ts";
import { holdPagesAt } from "./support/test-clock.ts";

/* a Wednesday afternoon: the next day is in the week strip, at every hour the tests are run */
let release: (() => void) | undefined;
beforeEach(() => {
  release = holdPagesAt("2026-12-02T14:00:00+09:00");
});
afterEach(() => {
  release?.();
});
let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const WRITE = `document.querySelector("[data-slot=day-list] input")`;
const AS_LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
const NEXT_DAY = `(() => { const days = [...document.querySelector('[role=group][aria-label="이번 주"]').querySelectorAll("[data-fade-active] button")]; return days[days.findIndex((each) => each.getAttribute("aria-current") === "date") + 1]; })()`;

/**
 * At 411x655 the writing line is pressed and the keyboard comes up as the emulator's does (655, 591, then 283); then the
 * element `find` names is pressed once: the finger down lets the field go, and it is lifted a frame or two later, before
 * the keyboard has left the window. Whether the element moved under the finger, and the address after.
 */
const pressOnce = async (find: string, name: string): Promise<{ moved: boolean; to: string }> => {
  const tab = await lab!.openWhen("/day", 411, 655, LIST_READY, AS_LIST);
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
  await rest(tab);
  const write = await centre(tab, WRITE, false);
  await tab.click(write.x, write.y);
  await untilTrue(tab, `document.activeElement === ${WRITE}`);
  await tab.viewport(411, 591);
  await wait(100);
  await tab.viewport(411, 283);
  await wait(700);
  /* the head of the day scrolls with the line that is written: the person goes back up to it, the keyboard still up */
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
  await rest(tab);
  const at = await centre(tab, find, false);
  await tab.mouse("mousePressed", at.x, at.y);
  await wait(30);
  const moved = await tab.evaluate<boolean>(
    `(() => { const box = ${find}.getBoundingClientRect(); return Math.abs(box.left + box.width / 2 - ${at.x}) > 0.5 || Math.abs(box.top + box.height / 2 - ${at.y}) > 0.5; })()`,
  );
  await tab.mouse("mouseReleased", at.x, at.y);
  await tab.viewport(411, 655);
  await wait(700);
  await keep(tab, name);
  const to = await tab.evaluate<string>("location.pathname");
  await tab.close();
  return { moved, to };
};

describe("a press while the keyboard is up", () => {
  test("app.tabs.35: (QA P2-1) at 411x655 with the keyboard up over the writing line, the first press on the next day of the week strip opens that day", async () => {
    expect(await pressOnce(NEXT_DAY, "keyboard-tap-next-day")).toEqual({
      moved: false,
      to: "/day/2026-12-03",
    });
  }, 120_000);

  test("app.tabs.35: (QA P2-1) at 411x655 with the keyboard up over the writing line, the first press on 돌아보기 opens the look back", async () => {
    const { moved, to } = await pressOnce(
      `document.querySelector("[data-slot=face-slot]")`,
      "keyboard-tap-review",
    );
    expect(moved).toBe(false);
    expect(to).toMatch(/review/);
  }, 120_000);
});
