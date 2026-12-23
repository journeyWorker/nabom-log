/**
 * A photo that did not get on the day is said in the line of the day's photos, in a real Chrome over the mock server:
 * no strip comes over the tabs, and neither the day's scroll, what is seen of it, nor the evening question moves.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { scrollTo, seen, settled } from "./support/day-scroll.ts";
import { openEvening } from "./support/evening.ts";
import { boxOf, keep } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const CELL = `document.querySelector("[data-slot=day-photo-line] [data-slot=photo-status]")`;
const AGAIN = `[...${CELL}.querySelectorAll("[data-fade-active] button")].find((each) => each.textContent.includes("다시 해보기"))`;
const CARD = `document.querySelector("[data-slot=evening-ask]")`;

/** A photo is chosen on the day's line of photos in a browser that cannot make it small, which can be tried again. */
const pickBroken = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    `(() => { window.__tries = 0; window.Worker = class { constructor() { window.__tries += 1; throw new Error("no worker"); } }; const input = document.querySelector("[data-slot=day-over] input[type=file]"); const files = new DataTransfer(); files.items.add(new File([new Uint8Array(4096)], "photo.jpg", { type: "image/jpeg" })); input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`,
  );

describe("schedule.day-scroll.24: a photo that did not get on the day is said on its line, and nothing moves", () => {
  test("schedule.day-scroll.24: it fails and is tried again with the day scrolled where it was, and the evening question stands where it was", async () => {
    const tab = await openEvening(lab!, 384, 778, "float");
    await scrollTo(tab, 120);
    const before = await seen(tab);
    expect(before.top).toBe(120);
    const card = await boxOf(tab, CARD);
    await pickBroken(tab);
    await untilTrue(tab, `${AGAIN} !== undefined`);
    await settled(tab);
    await keep(tab, "day-384-photo-failed");
    expect(await seen(tab)).toEqual(before);
    expect(await boxOf(tab, CARD)).toEqual(card);
    expect(
      await tab.evaluate<boolean>(
        `document.querySelector("main [data-slot=alert][role=alert]") === null`,
      ),
    ).toBe(true);
    /* tried again it fails again, and is said again in the same place */
    await tab.evaluate(`${AGAIN}.click()`);
    await untilTrue(tab, `window.__tries === 2 && ${AGAIN} !== undefined`);
    await settled(tab);
    expect(await seen(tab)).toEqual(before);
    expect(await boxOf(tab, CARD)).toEqual(card);
    await tab.close();
  }, 120_000);
});
