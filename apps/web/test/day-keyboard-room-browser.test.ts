/**
 * The writing line of the day and the soft keyboard on the smallest phone, in a real Chrome over the mock server (QA
 * 2026.12.02-2 P3-1, P3-2): with the keyboard up at 411×683 the window is 340px tall and the head of the day left the
 * list 30px, a line of 48px cut; and the question that stepped aside for the keyboard comes back over the rows when the
 * keyboard goes, which left the line it had been written in under the foot of the list.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { openEvening, raiseKeyboard } from "./support/evening.ts";
import { centre, keep, rest, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const WRITE = `document.querySelector("[data-slot=day-list] input")`;

const pressWrite = async (tab: Tab): Promise<void> => {
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
  await rest(tab);
  const at = await centre(tab, WRITE, false);
  await tab.click(at.x, at.y);
  await untilTrue(tab, `document.activeElement === ${WRITE}`);
};

/** The room the list has and whether the writing line is all in it. */
const seen = (tab: Tab) =>
  tab.evaluate<{ room: number; line: number; inside: boolean }>(
    `(() => { const at = ${WRITE}.getBoundingClientRect(); const room = document.querySelector("[data-slot=day-scroll]").getBoundingClientRect(); return { room: room.height, line: at.height, inside: at.top >= room.top - 0.5 && at.bottom <= room.bottom + 0.5 }; })()`,
  );

describe("the writing line and the keyboard", () => {
  test("schedule.evening-ask.keyboard.small.411: (QA P3-1) at 411x683 with the keyboard up the list has room for the writing line and the line is all in it", async () => {
    const tab = await openEvening(lab!, 411, 683, "inline");
    await pressWrite(tab);
    await raiseKeyboard(tab, 411, 683, 343);
    await wait(700);
    await rest(tab);
    await keep(tab, "day-keyboard-411x683");
    const up = await seen(tab);
    expect(up.room).toBeGreaterThanOrEqual(up.line * 2);
    expect(up.inside).toBe(true);
    await tab.close();
  }, 120_000);

  test("schedule.evening-ask.keyboard.back: (QA P3-2) the keyboard goes while the question stands over the rows again: the writing line the focus is in stays in the list's sight", async () => {
    const tab = await openEvening(lab!, 411, 866, "inline");
    await pressWrite(tab);
    await raiseKeyboard(tab, 411, 866, 343);
    await wait(700);
    await tab.viewport(411, 866);
    await wait(800);
    await rest(tab);
    await keep(tab, "day-keyboard-411x866-gone");
    expect(
      await tab.evaluate<boolean>(`document.querySelector("[data-slot=evening-ask]") !== null`),
    ).toBe(true);
    expect((await seen(tab)).inside).toBe(true);
    await tab.close();
  }, 120_000);
});
