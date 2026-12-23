/**
 * The one scroll of the day and the soft keyboard of a phone, in a real Chrome over the mock server (release QA P2-2): at
 * 384×778 a line written at the end of the day with the keyboard up (373px are left) left only the writing line in sight,
 * and the row it made went out over the top.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { INSTALLABLE, openList, SCROLL } from "./support/day-scroll.ts";
import { raiseKeyboard } from "./support/evening.ts";
import { boxOf, centre, keep, rest, titles, wait } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.fresh();
});
afterAll(async () => {
  await lab?.quit();
});

const WRITE = `document.querySelector("[data-slot=day-list] input")`;
const LAST = `[...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].at(-1)`;

/** The writing line at the end of the day is pressed, and the keyboard comes up under it. */
const writeWithKeyboard = async (tab: Tab, height: number, keyboard: number): Promise<void> => {
  await tab.evaluate(`${SCROLL}.scrollTop = 100000`);
  await rest(tab);
  const at = await centre(tab, WRITE, false);
  await tab.click(at.x, at.y);
  await untilTrue(tab, `document.activeElement === ${WRITE}`);
  await raiseKeyboard(tab, 384, height, keyboard);
  await wait(700);
  await rest(tab);
};

describe("schedule.day-scroll.23: with the keyboard up, the row just written and the writing line are both in sight", () => {
  /* 495: what the QA phone's keyboard left (the head of the day does not fold over 480); 373 and 437: the taller keyboards; 283: a low phone's */
  for (const [left, banner] of [
    [495, true],
    [495, false],
    [373, true],
    [373, false],
    [437, true],
    [283, false],
  ] as const) {
    test(`schedule.day-scroll.23: at 384x${left}${banner ? " with the install guide" : ""}, three titles and three Enters leave the last row and the line over the keyboard`, async () => {
      const tab = await openList(lab!, 384, 778, banner ? INSTALLABLE : "");
      expect(await tab.evaluate(`document.body.innerText.includes("앱 설치")`)).toBe(banner);
      await writeWithKeyboard(tab, 778, 778 - left);
      for (const title of ["우유 사기", "편지 쓰기", "창문 닫기"]) {
        await tab.type(title);
        await tab.key("Enter");
        await untilTrue(tab, `${LAST}.dataset.name === ${JSON.stringify(title)}`);
        await wait(700);
        await rest(tab);
        await keep(tab, `keyboard-384x${left}${banner ? "-banner" : ""}-${title.slice(0, 2)}`);
        const room = await boxOf(tab, SCROLL);
        const row = await boxOf(tab, LAST);
        const line = await boxOf(tab, WRITE);
        if (room === null || row === null || line === null) throw new Error("the day's rows");
        const seen = JSON.stringify({ title, room, row, line });
        expect(row.top, seen).toBeGreaterThanOrEqual(room.top - 0.5);
        expect(line.top, seen).toBeGreaterThanOrEqual(row.bottom - 0.5);
        /* clear of the fade at the foot too */
        expect(line.bottom, seen).toBeLessThanOrEqual(room.bottom - 23.5);
      }
      expect((await titles(tab, "list-rows")).slice(-3)).toEqual([
        "우유 사기",
        "편지 쓰기",
        "창문 닫기",
      ]);
    }, 120_000);
  }
});
