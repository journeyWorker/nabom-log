/**
 * What stands over the tabs when a photo did not get on the day, in a real Chrome over the mock server: outside the day's
 * one scroll, under the evening question that floats, and moving neither the scroll nor what is seen of it.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { pressAt, scrollTo, seen, settled } from "./support/day-scroll.ts";
import { openEvening } from "./support/evening.ts";
import { boxOf, keep } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const NOTICE = `[...document.querySelectorAll("main [data-slot=alert][role=alert]")].at(-1)`;
const CARD = `document.querySelector("[data-slot=evening-ask]")`;
const press = (name: string): string =>
  `[...${NOTICE}.querySelectorAll("button")].find((each) => each.textContent.trim() === "${name}")`;

/** A photo is chosen on the day's line of photos in a browser that cannot make it small, which can be tried again. */
const pickBroken = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    `(() => { window.__tries = 0; window.Worker = class { constructor() { window.__tries += 1; throw new Error("no worker"); } }; const input = document.querySelector("[data-slot=day-over] input[type=file]"); const files = new DataTransfer(); files.items.add(new File([new Uint8Array(4096)], "photo.jpg", { type: "image/jpeg" })); input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`,
  );

describe("schedule.day-scroll.24: a photo that did not get on the day is said over the tabs, outside the scroll", () => {
  test("schedule.day-scroll.24: it comes, is tried again and is closed with the day scrolled where it was, and the evening question stands on it", async () => {
    const tab = await openEvening(lab!, 384, 778, "float");
    await scrollTo(tab, 120);
    const before = await seen(tab);
    expect(before.top).toBe(120);
    const card = await boxOf(tab, CARD);
    await pickBroken(tab);
    await untilTrue(tab, `${NOTICE} !== undefined`);
    await settled(tab);
    await keep(tab, "day-384-photo-failed");
    const during = await seen(tab);
    const notice = await boxOf(tab, NOTICE);
    const lifted = await boxOf(tab, CARD);
    const tabs = await boxOf(tab, `document.querySelector("nav")`);
    if (notice === null || lifted === null || tabs === null || card === null)
      throw new Error("the notice, the question and the tabs");
    /* from the foot up: the tabs, the notice, the question; the day ends over the notice */
    expect(notice.bottom).toBeLessThanOrEqual(tabs.top + 0.5);
    expect(lifted.bottom).toBeLessThanOrEqual(notice.top + 0.5);
    expect(during.view.bottom).toBeLessThanOrEqual(notice.top + 0.5);
    expect(during.top).toBe(before.top);
    expect(during.week).toBe(before.week);
    expect(during.date).toBe(before.date);
    /* tried again it fails again, and is said again */
    await pressAt(tab, press("다시 해보기"));
    await untilTrue(tab, `window.__tries === 2 && ${NOTICE} !== undefined`);
    await settled(tab);
    expect((await seen(tab)).top).toBe(before.top);
    await pressAt(tab, press("닫기"));
    await untilTrue(tab, `${NOTICE} === undefined`);
    await settled(tab);
    expect(await seen(tab)).toEqual(before);
    expect(await boxOf(tab, CARD)).toEqual(card);
    await tab.close();
  }, 120_000);
});
