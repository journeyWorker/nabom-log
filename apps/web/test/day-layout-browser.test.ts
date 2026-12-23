/**
 * The day screen in a real browser (`support/day-lab.ts`): what jsdom cannot say, since it has no layout. The band of what
 * has no time and the axis are one scroll; nothing cuts the band, and what is opened in it is all there to be reached;
 * the day opens past the band on an hour whose label is whole, and the line over the axis says what is in the band.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { seedState } from "../mocks/seed.ts";
import { openDayLab, SHOWS_TIMETABLE, untilTrue, type DayLab } from "./support/day-lab.ts";
import { holdPagesAt } from "./support/test-clock.ts";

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
    // the day is opened in the afternoon, whatever hour the tests are run at (in the first hour of the day the band is still in view, in the last the axis ends under it)
    const release = holdPagesAt("2026-11-30T14:00:00+09:00");
    const tab = await lab.open(390, 844).finally(release);
    // a day with no plan at a time opens at its head: the band open, the axis under it (D87)
    const opening = await tab.evaluate<Opening>(READ_OPENING);
    expect(opening.clippers).toEqual([]);
    expect(opening.bandEnd).toBeGreaterThan(0);
    expect(opening.scrollTop).toBe(0);
    expect(opening.line).toBe(false);

    // the person scrolls past the band: the axis's hours are whole and the line over the axis says what is in the band
    await tab.evaluate(
      "(() => { const scroller = document.querySelector('[data-slot=day-scroll]'); scroller.scrollTop += Math.ceil(document.querySelector('[data-slot=untimed-band]').getBoundingClientRect().bottom - scroller.getBoundingClientRect().top); scroller.dispatchEvent(new Event('scroll')); })()",
    );
    await untilTrue(tab, "document.querySelector('[data-slot=passed-line]') !== null");
    const past = await tab.evaluate<Opening>(READ_OPENING);
    expect(past.line).toBe(true);
    expect(past.seenLabels).toBeGreaterThan(2);
    expect(past.cutLabels).toEqual([]);

    // the line takes the scroll back to the band, whole
    await tab.evaluate("document.querySelector('[data-slot=passed-line] button').click()");
    await untilTrue(
      tab,
      "Math.abs(document.querySelector('[data-slot=untimed-band]').getBoundingClientRect().top - document.querySelector('[data-slot=day-scroll]').getBoundingClientRect().top) < 1",
    );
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

describe("app.day.27: a band after a fade still keeps the hour in place", () => {
  for (const change of ["date", "view"] as const) {
    test(`app.day.27: the band after a fade keeps its hour when the ${change} changes`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      const today = "2026-11-30";
      const tomorrow = "2026-12-01";
      const seed = seedState(today);
      seed.items = seed.items.map((item) =>
        item.title === "세탁소 맡긴 옷 찾기"
          ? { ...item, when: { kind: "timed", start: "13:00", end: "14:00" } }
          : item,
      );
      const before = `localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(seed))}); ${change === "date" ? SHOWS_TIMETABLE : ""}`;
      const release = holdPagesAt(`${today}T14:00:00+09:00`);
      const active = "[data-slot=day-scroll] [data-fade-active]";
      try {
        const tab = await lab
          .openWhen(
            change === "date" ? "/day" : `/day/${tomorrow}`,
            /* the view pressed on a phone folds the band under the head (`schedule.day-scroll.08`); from 600 to 839px it is open over the hours */
            change === "date" ? 390 : 690,
            844,
            `document.querySelector('${active} [data-slot=${change === "date" ? "untimed-band" : "day-list"}]') !== null`,
            before,
          )
          .finally(release);
        if (change === "date") {
          /* past the head, at the day's end: a head that is seen stays as another day is opened, and the band is folded under it (`schedule.day-scroll.32`) */
          await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
          await untilTrue(tab, `document.querySelector("[data-slot=passed-line]") !== null`);
          await tab.evaluate(
            `(() => { const scroll = document.querySelector("[data-slot=day-scroll]"); window.__bands = 0; new MutationObserver(() => { window.__bands = Math.max(window.__bands, scroll.querySelectorAll("[data-slot=untimed-band]").length); }).observe(scroll, { childList: true, subtree: true }); document.querySelector("[data-slot=next-day]").click(); })()`,
          );
          await untilTrue(
            tab,
            `document.querySelector("main h2").textContent.startsWith("12월 1일") && document.querySelector("[data-slot=day-scroll]").getAttribute("aria-busy") === "false"`,
          );
        } else
          await tab.evaluate(
            `[...document.querySelectorAll('[role=radio]')].find((radio) => radio.textContent === ${JSON.stringify(m.day_view_timetable())}).click()`,
          );
        const band = `document.querySelector('${active} [data-slot=untimed-band]')`;
        await untilTrue(
          tab,
          `${band} !== null && ${band}.closest('[data-slot=day-scroll]').scrollTop > 0`,
        );
        await untilTrue(
          tab,
          `document.querySelectorAll('[data-slot=day-scroll] [data-slot=untimed-band], [data-slot=day-scroll] [data-slot=day-list]').length === 1`,
        );
        // A late width change runs ResizeObserver without moving the axis in the layout.
        // A late height change needs the same amount of scroll compensation to keep the hour still.
        const movement = await tab.evaluate<{
          width: number;
          height: number;
          grew: number;
        }>(`(async () => {
          const band = ${band};
          const scroll = band.closest('[data-slot=day-scroll]');
          const resize = (write) => new Promise((done) => {
            const observer = new ResizeObserver(() => {
              observer.disconnect();
              requestAnimationFrame(() => requestAnimationFrame(done));
            });
            observer.observe(band);
            write();
          });
          const top = scroll.scrollTop;
          await resize(() => band.style.width = (band.offsetWidth - 1) + 'px');
          const wide = scroll.scrollTop;
          const height = band.offsetHeight;
          await resize(() => band.style.paddingBottom = (parseFloat(getComputedStyle(band).paddingBottom) + 32) + 'px');
          return { width: wide - top, height: scroll.scrollTop - wide, grew: band.offsetHeight - height };
        })()`);
        expect(movement).toEqual({ width: 0, height: 32, grew: 32 });
        /* the day turned with the band that left still there beside this one */
        if (change === "date") expect(await tab.evaluate("window.__bands")).toBe(2);
        /* this band is still the one the day knows after the other has gone: the line over the axis says it once it has
         * gone by and not while it is seen, and a press on the line goes back to it */
        const scrollTo = (top: string) =>
          tab.evaluate(
            `(() => { const band = ${band}; const scroll = band.closest('[data-slot=day-scroll]'); scroll.scrollTop = ${top}; scroll.dispatchEvent(new Event('scroll')); })()`,
          );
        await scrollTo("0");
        await untilTrue(tab, `document.querySelector("[data-slot=passed-line]") === null`);
        await scrollTo(
          "Math.ceil(band.getBoundingClientRect().bottom - scroll.getBoundingClientRect().top + scroll.scrollTop)",
        );
        await untilTrue(tab, `document.querySelector("[data-slot=passed-line]") !== null`);
        await tab.evaluate(`document.querySelector("[data-slot=passed-line] button").click()`);
        await untilTrue(
          tab,
          `Math.abs(${band}.getBoundingClientRect().top - document.querySelector("[data-slot=day-scroll]").getBoundingClientRect().top) < 1`,
        );
      } finally {
        await lab.fresh();
      }
    }, 120_000);
  }
});

/** The pill of now and its line, and the date line's date, summary and weather: where they are on the page. */
const READ_LINES = `(() => {
  const box = (element) => { const rect = element.getBoundingClientRect(); return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, height: rect.height }; };
  const now = document.querySelector("[data-slot=now-line]");
  const pill = document.querySelector("[data-slot=now-pill]");
  const date = [...document.querySelectorAll("h2")].find((each) => /요일/.test(each.textContent));
  const summary = [...document.querySelectorAll("p")].find((each) => /해냄/.test(each.textContent));
  const weather = document.querySelector("[data-slot=weather]");
  const pickLink = [...document.querySelectorAll("a")].find((each) => /동네/.test(each.textContent));
  const strip = [...document.querySelectorAll("[role=group] button")].slice(0, 7).map((each) => each.getBoundingClientRect().width);
  return {
    pick: pickLink === undefined ? null : box(pickLink),
    pill: pill === null ? null : box(pill.firstElementChild),
    line: now === null ? null : box(now.lastElementChild),
    names: [...document.querySelectorAll("[data-slot=time-axis] button > span.tabular, [data-slot=axis-end] > span")].map((each) => box(each)),
    end: (() => { const end = document.querySelector("[data-slot=axis-end]"); return end === null ? null : box(end); })(),
    date: box(date),
    dateBox: box(date),
    summary: box(summary),
    weather: box(weather),
    strip,
  };
})()`;

interface Lines {
  /** The way to choose the place of the weather, when none is chosen. */
  readonly pick: { left: number } | null;
  readonly pill: { left: number; right: number; top: number; bottom: number } | null;
  readonly line: { left: number; top: number; bottom: number } | null;
  readonly names: ReadonlyArray<{ left: number; right: number; top: number; bottom: number }>;
  readonly end: { top: number } | null;
  readonly date: { height: number };
  readonly dateBox: { left: number };
  readonly summary: { left: number; right: number; top: number; bottom: number };
  readonly weather: { left: number; right: number; top: number; bottom: number };
  readonly strip: ReadonlyArray<number>;
}

const apart = (a: Lines["summary"], b: Lines["weather"]): boolean =>
  a.right <= b.left + 0.5 ||
  b.right <= a.left + 0.5 ||
  a.bottom <= b.top + 0.5 ||
  b.bottom <= a.top + 0.5;

describe("app.day.32: the line of now is at the time, and the date line holds at 390, 690 and 859", () => {
  test("app.day.32: the pill and its line share one centre, the date is one line, the summary is not under the weather, and a day of the week is 44px or more", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    for (const width of [390, 690, 859]) {
      const tab = await lab.open(width, 844);
      const seen = await tab.evaluate<Lines>(READ_LINES);
      // the line is drawn where the time is: the pill's centre is the line's centre
      if (seen.pill !== null && seen.line !== null)
        expect(
          Math.abs((seen.pill.top + seen.pill.bottom) / 2 - (seen.line.top + seen.line.bottom) / 2),
        ).toBeLessThan(1.5);
      // no name of an hour is under the pill or the line, and the day's end has its name and line (a name is not hidden by the time)
      expect(seen.names).toHaveLength(25);
      for (const name of seen.names) {
        if (seen.pill !== null)
          expect(
            name.right <= seen.pill.left ||
              seen.pill.right <= name.left ||
              name.bottom <= seen.pill.top ||
              seen.pill.bottom <= name.top,
            `a name is under the pill at ${width}px`,
          ).toBe(true);
        if (seen.line !== null)
          expect(name.right, `a name is under the line at ${width}px`).toBeLessThanOrEqual(
            seen.line.left + 0.5,
          );
      }
      expect(seen.end).not.toBeNull();
      // the way to choose the place begins where the date does (C-656): no width of the weather's is put before it
      if (seen.pick !== null)
        expect(Math.abs(seen.pick.left - seen.dateBox.left), `at ${width}px`).toBeLessThan(1);
      expect(seen.date.height).toBeLessThan(36);
      expect(apart(seen.summary, seen.weather), `at ${width}px`).toBe(true);
      for (const each of seen.strip) expect(each, `at ${width}px`).toBeGreaterThanOrEqual(44);
    }
  });
});
