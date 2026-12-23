/**
 * The folded card of the days that are coming on the to-do tab (412px), in a real Chrome over the mock server: it shows the
 * first three of a longer list, and its third row moves one down as every row of a list does (D100 F5): it trades with
 * the fourth, which comes into the card, the reader is told its place in the whole list, the focus stays in the card on
 * the row that came in, and what is below the card is not pushed by the trade (D40).
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { keep, titles, wait } from "./support/list-order.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab | undefined;
let release: (() => void) | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});
afterEach(async () => {
  release?.();
  release = undefined;
  await lab?.fresh();
});

const ROWS = `[...document.querySelectorAll("[data-slot=upcoming-rows] > [data-slot=reorder-row]")]`;
/** Where the line under the card stands, at each frame from now: the trade moves nothing below the card. */
const RECORD_BELOW = `(() => { window.__below = []; const line = document.querySelector("[data-slot=upcoming-rows] ~ ul"); const tick = () => { window.__below.push(Math.round(line.getBoundingClientRect().top)); if (window.__below.length < 40) requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;

describe("schedule.list-order.34: the third row of the folded card of the days that are coming", () => {
  /* the fourth is a plan, and on the eve of Christmas a red day, which has no 아래로: its line has the focus */
  test.each([
    { today: "2026-12-23", red: false },
    { today: "2026-12-24", red: true },
  ])(
    "schedule.list-order.34: at 412px the third row of the folded card has 아래로, and Enter on it trades it with the fourth, which comes into the card with the focus on its 아래로, the reader told 4th of all, and nothing below the card moved ($today)",
    async ({ today, red }) => {
      release = holdPagesAt(`${today}T14:00:00+09:00`);
      const tab = await lab!.openWhen(
        "/someday",
        412,
        900,
        `${ROWS}.length === 3 && document.querySelector("[data-slot=upcoming-rows] ~ ul [aria-haspopup=dialog]") !== null`,
      );
      const before = await titles(tab, "upcoming-rows");
      const third = before[2];
      if (third === undefined) throw new Error("three rows in the card");
      /* the whole list, as the sheet has it */
      await tab.evaluate(
        `document.querySelector("[data-slot=upcoming-rows] ~ ul [aria-haspopup=dialog]").click()`,
      );
      await untilTrue(
        tab,
        `document.querySelector("[role=dialog] [data-slot=reorder-row]") !== null`,
      );
      const all = await tab.evaluate<ReadonlyArray<string>>(
        `[...document.querySelector("[role=dialog]").querySelectorAll("[data-slot=reorder-row]")].map((row) => row.dataset.name)`,
      );
      await tab.key("Escape");
      await untilTrue(tab, `document.querySelector("[role=dialog]") === null`);
      await wait(400);
      const fourth = all[3];
      if (fourth === undefined) throw new Error("more than three days coming");
      expect(all.slice(0, 3)).toEqual(before);
      expect(fourth === "크리스마스").toBe(red);

      const down = `${ROWS}[2].querySelector("[data-move=down]")`;
      expect(await tab.evaluate<boolean>(`${down} !== null`)).toBe(true);
      await tab.evaluate(`${down}.focus()`);
      await tab.evaluate(RECORD_BELOW);
      await tab.key("Enter");
      await untilTrue(
        tab,
        `${ROWS}.map((row) => row.dataset.name).join("|") === ${JSON.stringify([before[0], before[1], fourth].join("|"))}`,
      );
      await wait(600);
      await keep(tab, "todo-upcoming-third-down-412");

      expect(
        await tab.evaluate<string | undefined>(
          `document.activeElement?.closest("[data-slot=reorder-row]")?.dataset.name`,
        ),
      ).toBe(fourth);
      expect(
        await tab.evaluate<string | null>(`document.activeElement?.dataset.move ?? null`),
      ).toBe(red ? null : "down");
      expect(
        await tab.evaluate<string>(
          `document.querySelector("[data-slot=upcoming-rows] + [aria-live]")?.textContent ?? ""`,
        ),
      ).toContain(`${all.length}개 중 4번째`);
      const below = await tab.evaluate<ReadonlyArray<number>>("window.__below");
      expect(Math.max(...below) - Math.min(...below)).toBeLessThanOrEqual(1);

      /* the sheet has the third after the fourth, the rest where they were */
      await tab.evaluate(
        `document.querySelector("[data-slot=upcoming-rows] ~ ul [aria-haspopup=dialog]").click()`,
      );
      await untilTrue(
        tab,
        `document.querySelector("[role=dialog] [data-slot=reorder-row]") !== null`,
      );
      const after = await tab.evaluate<ReadonlyArray<string>>(
        `[...document.querySelector("[role=dialog]").querySelectorAll("[data-slot=reorder-row]")].map((row) => row.dataset.name)`,
      );
      expect(after).toEqual([all[0], all[1], fourth, third, ...all.slice(4)]);
      await tab.close();
    },
    120_000,
  );
});
