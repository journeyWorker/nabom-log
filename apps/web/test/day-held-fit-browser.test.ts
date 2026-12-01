/**
 * The line that says what to do while a to-do is in hand, at the sizes of the QA's tablet (1280×744) and fold (347px
 * column): the page is the height of the window (it does not scroll, so the line is seen), and the line says how to put
 * the to-do and keeps `그만두기` whatever the title is (review 2026.12.02-2 P2-1, P3-7).
 */
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { centre, LIST_READY, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab | undefined;
let release: (() => void) | undefined;
beforeEach(async () => {
  release = holdPagesAt("2026-12-01T10:00:00+09:00");
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.quit();
  release?.();
});

const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
const SIDE_ROW = `document.querySelector("[data-slot=side-rows] [data-slot=side-row]")`;
const SIDE_READY = `document.querySelectorAll('[data-slot=side-rows] [data-slot=side-row]').length > 0`;
const LINE = `document.querySelector("[data-slot=held-line]")`;

const takeInHand = async (tab: Tab): Promise<void> => {
  const at = await centre(tab, SIDE_ROW);
  await tab.click(at.x, at.y);
  await untilTrue(tab, `${SIDE_ROW}.getAttribute("aria-pressed") === "true"`);
  await untilTrue(tab, `${LINE}?.getBoundingClientRect().height >= 44`);
  /* the line has opened (200ms) and the day around it has given the room */
  await wait(600);
};

describe("the line of a to-do in hand is seen on the tablet and the fold (P2-1, P3-7)", () => {
  test("schedule.list-order.49: at 1280×744 the list's page is the window's height with the to-do in hand, and the line is inside the window (P2-1)", async () => {
    const tab = await lab!.openWhen(
      "/day",
      1280,
      744,
      `${LIST_READY} && ${SIDE_READY}`,
      LIST,
    );
    await takeInHand(tab);
    const page = await tab.evaluate<{ scroll: number; inner: number; bottom: number }>(
      `({ scroll: document.documentElement.scrollHeight, inner: innerHeight, bottom: ${LINE}.getBoundingClientRect().bottom })`,
    );
    expect(page.scroll).toBeLessThanOrEqual(page.inner);
    expect(page.bottom).toBeLessThanOrEqual(page.inner);
    await tab.close();
  }, 120_000);

  test("schedule.list-order.48: at 347px wide the line keeps how to put the to-do and 그만두기 with a title that is long (P3-7)", async () => {
    const tab = await lab!.openWhen(
      "/day",
      859,
      898,
      `${LIST_READY} && ${SIDE_READY}`,
      LIST,
    );
    await takeInHand(tab);
    const words = await tab.evaluate<{
      column: number;
      how: string;
      cut: boolean;
      before: boolean;
      cancel: boolean;
    }>(
      `(() => { const line = ${LINE}; const box = line.getBoundingClientRect(); const cancel = line.querySelector("button").getBoundingClientRect(); const how = [...line.querySelectorAll("span")].filter((each) => each.textContent.includes("놓을 날짜나 자리를 눌러 주세요") && ![...each.children].some((child) => child.textContent.includes("놓을 날짜나"))).at(0); const own = how.getBoundingClientRect(); return { column: box.width, how: how.textContent, cut: how.scrollWidth > how.clientWidth, before: own.right <= cancel.left + 0.5 && own.left >= box.left, cancel: cancel.right <= box.right + 0.5 && cancel.width > 0 }; })()`,
    );
    expect(words.column).toBeLessThan(360);
    expect(words.how).toContain("놓을 날짜나 자리를 눌러 주세요");
    expect(words.cut).toBe(false);
    expect(words.before).toBe(true);
    expect(words.cancel).toBe(true);
    await tab.close();
  }, 120_000);
});
