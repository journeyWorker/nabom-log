/**
 * The day screen in a real browser (`support/day-lab.ts`): what jsdom cannot say, since it has no layout. The band of what
 * has no time and the axis are one scroll; nothing cuts the band, and what is opened in it is all there to be reached;
 * the day opens past the band on an hour whose label is whole, and the line over the axis says what is in the band.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

interface Opening {
  readonly scrollTop: number;
  readonly bandEnd: number;
  readonly line: boolean;
  /** The hour labels that the top of what is seen cuts in two (the line over the axis is not seen through). */
  readonly cutLabels: ReadonlyArray<string>;
  readonly seenLabels: number;
  /** The scroll's boxes that hold the band and clip it. */
  readonly clippers: ReadonlyArray<string>;
}

/** Where the day opens: the labels at the top, and what clips the band. */
const READ_OPENING = `(() => {
  const scroller = document.querySelector("[data-slot=day-scroll]");
  const band = document.querySelector("[data-slot=untimed-band]");
  const line = document.querySelector("[data-slot=passed-line] button");
  const top = Math.max(scroller.getBoundingClientRect().top, line === null ? 0 : line.getBoundingClientRect().bottom);
  const labels = [...document.querySelectorAll("[data-slot=time-axis] span[aria-hidden]")].filter((each) => each.textContent.trim() !== "" && getComputedStyle(each).visibility !== "hidden" && each.children.length === 0);
  const seen = labels.filter((each) => each.getBoundingClientRect().bottom > top && each.getBoundingClientRect().top < scroller.getBoundingClientRect().bottom);
  const clippers = [];
  for (let node = band; node !== scroller && node !== null; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowY !== "visible" || style.maxHeight !== "none") clippers.push(node.getAttribute("data-slot") + ":" + style.overflowY + ":" + style.maxHeight);
  }
  return {
    scrollTop: scroller.scrollTop,
    bandEnd: band.offsetTop + band.offsetHeight,
    line: line !== null,
    cutLabels: seen.filter((each) => each.getBoundingClientRect().top < top).map((each) => each.textContent),
    seenLabels: seen.length,
    clippers,
  };
})()`;

/** Every plan row of the band is brought into the view (as a person scrolls to it) and asked whether the scroll and every box on the way show it whole. */
const READ_ROWS = `(() => {
  const scroller = document.querySelector("[data-slot=day-scroll]");
  const rows = [...document.querySelectorAll("[data-slot=band-rows] > *")];
  const cut = [];
  for (const row of rows) {
    row.scrollIntoView({ block: "nearest" });
    const box = row.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    let whole = box.height > 0 && box.top >= view.top - 0.5 && box.bottom <= view.bottom + 0.5;
    for (let node = row.parentElement; node !== scroller && node !== null; node = node.parentElement) {
      const clip = getComputedStyle(node);
      if (clip.overflowY === "visible") continue;
      const inside = node.getBoundingClientRect();
      if (box.top < inside.top - 0.5 || box.bottom > inside.bottom + 0.5) whole = false;
    }
    if (!whole) cut.push(row.textContent.slice(0, 12));
  }
  return { rows: rows.length, cut };
})()`;

describe("app.day.27: the day is one scroll in which the band is as high as it is, and nothing of it is cut", () => {
  test("app.day.27: it opens past the band on an hour whose label is whole, the line over the axis brings the scroll back to the band, and after N개 더 every plan is there to be reached whole", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open(390, 844);
    // the day opens on the axis: the band is above, one scroll away, and its line stands over the axis
    const opening = await tab.evaluate<Opening>(READ_OPENING);
    expect(opening.clippers).toEqual([]);
    expect(opening.bandEnd).toBeGreaterThan(0);
    expect(opening.scrollTop).toBeGreaterThanOrEqual(opening.bandEnd);
    expect(opening.line).toBe(true);
    expect(opening.seenLabels).toBeGreaterThan(2);
    expect(opening.cutLabels).toEqual([]);

    // the line takes the scroll back to the band, whole
    await tab.evaluate("document.querySelector('[data-slot=passed-line] button').click()");
    await untilTrue(tab, "document.querySelector('[data-slot=day-scroll]').scrollTop === 0");
    await untilTrue(tab, "document.querySelector('[data-slot=passed-line]') === null");

    // opening the rest gives room below (200ms) and every plan is whole where the scroll can bring it
    const before = await tab.evaluate<number>(
      "document.querySelector('[data-slot=untimed-band]').offsetHeight",
    );
    await tab.evaluate(
      "[...document.querySelectorAll('button')].find((each) => /^\\d+개 더$/.test(each.textContent.trim())).click()",
    );
    await untilTrue(
      tab,
      "[...document.querySelectorAll('button')].some((each) => each.getAttribute('aria-expanded') === 'true' && each.textContent.trim() === '접기')",
    );
    // the band comes to its height: it is the same two frames twice
    await tab.evaluate(
      `new Promise((done) => { const band = document.querySelector('[data-slot=untimed-band]'); let last = -1; let still = 0; const look = () => { still = band.offsetHeight === last ? still + 1 : 0; last = band.offsetHeight; if (still >= 12) done(true); else requestAnimationFrame(look); }; look(); })`,
    );
    const after = await tab.evaluate<number>(
      "document.querySelector('[data-slot=untimed-band]').offsetHeight",
    );
    expect(after).toBeGreaterThan(before);
    const read = await tab.evaluate<{ rows: number; cut: ReadonlyArray<string> }>(READ_ROWS);
    // not vacuous: the day has more plans than the three the band shows first
    expect(read.rows).toBeGreaterThanOrEqual(5);
    expect(read.cut).toEqual([]);
  }, 120_000);
});
