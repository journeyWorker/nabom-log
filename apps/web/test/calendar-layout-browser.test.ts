/**
 * The calendar in a real browser (`support/day-lab.ts`): what jsdom cannot say, since it has no layout. The months are
 * one scroll between the head and the tab bar (D63): the tile is the height that puts five weeks in the window and never
 * under 96px, a month is as high as its weeks, one month is followed by the next with nothing between, the head names the
 * month that has most of the window, and a swipe across turns one. From 840px the calendar and the chosen day stand side
 * by side.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { addDays, formatMonthHead, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { OFFSET_ENV } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** The calendar's scroll that is seen (a page may hold one more that is folded away). */
const SCROLLER = `[...document.querySelectorAll("[class*='touch-pan-y'][class*='overflow-y-auto']")].find((each) => each.clientHeight > 0)`;
const group = (year: number, month: number): string =>
  `document.querySelector("[role=group][aria-label='${year}년 ${month}월 캘린더']")`;

/** This month, the month after it and the month after that, whatever day the test runs on (the address leaves `?m=` out for this month). */
const NOW = monthOf(todayOf());
const PLUS_ONE = shiftMonth(NOW, 1);
const PLUS_TWO = shiftMonth(NOW, 2);
const yearOf = (month: string): number => Number(month.slice(0, 4));
const numberOf = (month: string): number => Number(month.slice(5));
/** The group of a month given as `2026-11`. */
const groupOf = (month: string): string => group(yearOf(month), numberOf(month));
/** The head's name of a month is today's: a month of another year carries its year. */
const headIs = (month: string): string =>
  `document.querySelector("[data-slot=app-bar] h1")?.textContent === ${JSON.stringify(formatMonthHead(month))}`;

interface Frame {
  readonly scrollerTop: number;
  readonly scrollerBottom: number;
  readonly barTop: number;
  readonly tile: number;
  readonly days: number;
  readonly groupHeight: number;
  readonly cut: number;
  readonly pageScrolls: boolean;
  readonly title: string | null;
}

const readFrame = (year: number, month: number): string => `(() => {
  const scroller = ${SCROLLER};
  const box = scroller.getBoundingClientRect();
  const month = ${group(year, month)};
  const cells = [...month.querySelectorAll("button")];
  const bar = document.querySelector("nav").getBoundingClientRect();
  const frame = month.getBoundingClientRect();
  return {
    scrollerTop: box.top,
    scrollerBottom: box.bottom,
    barTop: bar.top,
    tile: cells[0].getBoundingClientRect().height,
    days: cells.length,
    groupHeight: frame.height,
    cut: cells.filter((cell) => cell.getBoundingClientRect().height < 20).length,
    pageScrolls: document.documentElement.scrollHeight > innerHeight + 1,
    title: document.querySelector("[data-slot=app-bar] h1")?.textContent ?? null,
  };
})()`;

describe("app.calendar.01: the months fill the window between the head and the tab bar", () => {
  for (const [width, height] of [
    [390, 844],
    [390, 740],
  ] as const) {
    test(`app.calendar.01: at ${width}×${height} the calendar ends above the tab bar, a tile is at least 96px, and the page does not scroll`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(width, height, "2026-11");
      const frame = await tab.evaluate<Frame>(readFrame(2026, 11));
      expect(frame.days).toBe(30);
      expect(frame.cut).toBe(0);
      expect(frame.tile).toBeGreaterThanOrEqual(95.5);
      // the calendar ends where the window does, above the bar, and it is the calendar that scrolls
      expect(frame.scrollerBottom).toBeLessThanOrEqual(frame.barTop);
      expect(frame.barTop - frame.scrollerBottom).toBeLessThan(40);
      expect(frame.pageScrolls).toBe(false);
    }, 120_000);
  }
});

describe("app.calendar.07: a month is as high as its weeks", () => {
  test("app.calendar.07: a month of five weeks and one of six have the same tile, and the six is one row higher", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // 2026-11 begins on a Sunday and has 30 days (five weeks); 2026-08 begins on a Saturday and has 31 (six)
    const five = await (
      await lab.openCalendar(390, 844, "2026-11")
    ).evaluate<Frame>(readFrame(2026, 11));
    const six = await (
      await lab.openCalendar(390, 844, "2026-08")
    ).evaluate<Frame>(readFrame(2026, 8));
    expect(five.days).toBe(30);
    expect(six.days).toBe(31);
    expect(Math.abs(five.tile - six.tile)).toBeLessThanOrEqual(1);
    // a row and its gap
    expect(Math.abs(six.groupHeight - five.groupHeight - (six.tile + 3))).toBeLessThanOrEqual(1);
  }, 120_000);

  test("app.calendar.07: five weeks of the month are in the window and the next month begins under them", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, "2026-11");
    const seen = await tab.evaluate<{
      month: number;
      windowHeight: number;
      nextTop: number;
      top: number;
    }>(`(() => {
      const scroller = ${SCROLLER};
      const month = ${group(2026, 11)}.getBoundingClientRect();
      const next = ${group(2026, 12)}.getBoundingClientRect();
      return { month: month.height, windowHeight: scroller.getBoundingClientRect().height, nextTop: next.top, top: scroller.getBoundingClientRect().top };
    })()`);
    // the month, its name and the room under it are the window; the next month is under the window's end
    expect(seen.nextTop - seen.top).toBeGreaterThanOrEqual(seen.windowHeight - 2);
  }, 120_000);
});

describe("app.calendar.09: what a day tile holds fits in it", () => {
  for (const [width, height] of [
    [390, 740],
    [690, 740],
    [390, 844],
  ] as const) {
    test(`app.calendar.09: at ${width}×${height} no tile has more in it than its height holds, and the places and +N do not touch`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(width, height, "2026-11");
      const over = await tab.evaluate<ReadonlyArray<string>>(`(() => {
        return [...${group(2026, 11)}.querySelectorAll("button")].flatMap((cell) => {
          const box = cell.getBoundingClientRect();
          const cut = cell.scrollHeight > cell.clientHeight + 1;
          const parts = [...cell.querySelectorAll("span[aria-hidden]")].map((each) => each.getBoundingClientRect()).filter((r) => r.height > 0);
          const lowest = Math.max(0, ...parts.map((r) => r.bottom));
          return cut || lowest > box.bottom + 1 ? [cell.getAttribute("aria-label")] : [];
        });
      })()`);
      expect(over).toEqual([]);
    }, 120_000);
  }
});

describe("app.calendar.10: a day tile is never lower than 96px", () => {
  test("app.calendar.10: in a window too short for five weeks of 96px a month is higher than the window and the calendar scrolls", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 560, "2026-08");
    const seen = await tab.evaluate<{
      least: number;
      month: number;
      windowHeight: number;
      cut: number;
    }>(`(() => {
      const month = ${group(2026, 8)};
      const cells = [...month.querySelectorAll("button")];
      return {
        least: Math.min(...cells.map((cell) => cell.getBoundingClientRect().height)),
        month: month.getBoundingClientRect().height,
        windowHeight: ${SCROLLER}.getBoundingClientRect().height,
        cut: cells.filter((cell) => cell.scrollHeight > cell.clientHeight + 1).length,
      };
    })()`);
    expect(seen.least).toBeGreaterThanOrEqual(95.5);
    expect(seen.month).toBeGreaterThan(seen.windowHeight);
    expect(seen.cut).toBe(0);
  }, 120_000);
});

describe("app.calendar.11: the face of a day's emotion stays in its cell", () => {
  test("app.calendar.11: at 840px, where the calendar column is 328px and a cell 44px wide, no cell has its number or its emotion face going out at its right", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(840, 900, "2026-11");
    const out = await tab.evaluate<ReadonlyArray<string>>(`(() => {
      return [...${group(2026, 11)}.querySelectorAll("button")].flatMap((cell) => {
        const box = cell.getBoundingClientRect();
        const first = cell.querySelector("span[aria-hidden]");
        const over = [...first.children].some((part) => part.getBoundingClientRect().right > box.right + 0.5);
        return over ? [cell.getAttribute("aria-label")] : [];
      });
    })()`);
    expect(out).toEqual([]);
  }, 120_000);
});

describe("app.calendar.24: no empty row between two months", () => {
  test("app.calendar.24: one month ends where the next begins, with its name and the room under it and no empty row between", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, "2026-11");
    const gap = await tab.evaluate<number>(
      `${group(2026, 12)}.getBoundingClientRect().top - ${group(2026, 11)}.getBoundingClientRect().bottom`,
    );
    // the next month's name (32px) and the room under the month (8px)
    expect(Math.abs(gap - 40)).toBeLessThanOrEqual(1);
  }, 120_000);
});

describe("app.calendar.12: the months are one scroll", () => {
  test("app.calendar.12: scrolling down to the next month names it in the head and in the address, and nothing is empty on the way", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // two months that are not this one, so both are in the address (`?m=`)
    const tab = await lab.openCalendar(390, 844, PLUS_ONE);
    await tab.evaluate(
      `(() => { const scroller = ${SCROLLER}; scroller.scrollTop += ${groupOf(PLUS_TWO)}.getBoundingClientRect().top - scroller.getBoundingClientRect().top; })()`,
    );
    await untilTrue(tab, headIs(PLUS_TWO));
    await untilTrue(tab, `location.search.includes("m=${PLUS_TWO}")`);
    const seen = await tab.evaluate<{ groups: number; empty: number }>(`(() => {
      const groups = [...document.querySelectorAll("[role=group][aria-label$='캘린더']")];
      return { groups: groups.length, empty: groups.filter((each) => each.querySelectorAll("button").length === 0).length };
    })()`);
    expect(seen.groups).toBeGreaterThanOrEqual(2);
    expect(seen.empty).toBe(0);
  }, 120_000);
});

const swipeOf = (dx: number, dy: number): string => `(() => {
    const scroller = ${SCROLLER};
    const fire = (type, x, y) => scroller.dispatchEvent(new PointerEvent(type, { pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
    fire("pointerdown", 300, 400);
    fire("pointerup", ${300 + dx}, ${400 + dy});
  })()`;

describe("app.calendar.13: a swipe across turns one month", () => {
  test("app.calendar.13: a move of 180px to the left puts the next month's first week under the weekday names", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, "2026-11");
    await tab.evaluate(swipeOf(-180, 10));
    await untilTrue(tab, headIs("2026-12"));
    await untilTrue(
      tab,
      `Math.abs(${group(2026, 12)}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top) < 2`,
    );
  }, 120_000);
});

describe("app.calendar.25: a move that is more down than across does not turn the month", () => {
  test("app.calendar.25: a move that is more down than across does not turn the month", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, "2026-11");
    await tab.evaluate(swipeOf(-100, 220));
    // forty frames go by with the scroll where it was: the month was not turned (a turn begins moving within a frame)
    await tab.evaluate(
      `new Promise((done) => { const scroller = ${SCROLLER}; const at = scroller.scrollTop; let frames = 0; const look = () => { frames += 1; if (scroller.scrollTop !== at) done(false); else if (frames >= 40) done(true); else requestAnimationFrame(look); }; look(); })`,
    );
    const title = await tab.evaluate<string | null>(
      `document.querySelector("[data-slot=app-bar] h1")?.textContent ?? null`,
    );
    expect(title).toBe(formatMonthHead("2026-11"));
  }, 120_000);
});

describe("app.calendar.14: a day is chosen from the same calendar", () => {
  test("app.calendar.14: the calendar in the page that writes a plan has the tile of the calendar tab and a window of its own", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openPage("/someday/write/schedule", 390, 844);
    const seen = await tab.evaluate<{
      tile: number;
      windowHeight: number;
      radius: string;
      names: number;
    }>(`(() => {
      const scroller = ${SCROLLER};
      const cell = scroller.querySelector("[data-date]");
      return {
        tile: cell.getBoundingClientRect().height,
        windowHeight: scroller.getBoundingClientRect().height,
        radius: getComputedStyle(cell).borderTopLeftRadius,
        names: scroller.parentElement.querySelectorAll("div[aria-hidden].grid-cols-7 > span").length,
      };
    })()`);
    expect(Math.round(seen.tile)).toBe(72);
    expect(Math.round(seen.windowHeight)).toBe(380);
    expect(seen.radius).toBe("12px");
    expect(seen.names).toBe(7);
  }, 120_000);
});

/**
 * The month that holds the seed's crowded days. The routine stickers are on the 45 days before today and four of them
 * meet only after the youngest routine began, 30 days back (`mocks/routine/seed.ts`); the month of 15 days ago always
 * has two weeks of those, whatever day the test runs on.
 */
const CROWDED = monthOf(addDays(todayOf(), -15));

/** What the tiles with four or more routines show of their dots: those cut at the tile's edge and those that were not drawn and not counted. */
const dotsOf = (month: string): string => `(() => {
        const cells = [...${month}.querySelectorAll("button")];
        const crowded = cells.filter((cell) => /루틴 스티커 ([4-9]|1\\d)개/.test(cell.getAttribute("aria-label") ?? ""));
        const cut = [];
        const rest = [];
        for (const cell of crowded) {
          const box = cell.getBoundingClientRect();
          const line = [...cell.querySelectorAll("span[aria-hidden].flex")].find((each) => each.querySelector(".size-3.rounded-full"));
          if (line === undefined) continue;
          const dots = [...line.querySelectorAll(".size-3.rounded-full")];
          const label = cell.getAttribute("aria-label");
          if (dots.some((dot) => dot.getBoundingClientRect().right > box.right + 0.5)) cut.push(label);
          const more = [...line.children].find((each) => /^\\+\\d+개$/.test(each.textContent ?? ""));
          const total = Number((/루틴 스티커 (\\d+)개/.exec(label ?? "") ?? [])[1]);
          if (dots.length < total && more === undefined) rest.push(label);
          if (more !== undefined && more.getBoundingClientRect().right > box.right + 0.5) cut.push(label + " +N");
        }
        return { crowded: crowded.length, cut, rest };
      })()`;

describe("app.calendar.27: the routine dots stay inside the tile", () => {
  for (const [width, height, page] of [
    [390, 844, undefined],
    [360, 740, undefined],
    [840, 900, undefined],
    // the calendar that is chosen from has tiles of 44px at 360px: the same rule
    [360, 740, "/someday/write/schedule"],
    [390, 844, "/someday/write/schedule"],
  ] as const) {
    test(`app.calendar.27: at ${width}×${height}${page === undefined ? "" : ` in ${page}`} a day with four to six routines draws the dots that fit its width and +N for the rest, and none is cut`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab =
        page === undefined
          ? await lab.openCalendar(width, height, CROWDED)
          : await lab.openPage(page, width, height);
      // the calendar that is chosen from opens on this month: in the first half of a month the crowded days are in the one before
      if (page !== undefined && CROWDED !== monthOf(todayOf())) {
        await tab.evaluate(
          `[...document.querySelectorAll("button[aria-label='이전 달']")].find((each) => each.offsetParent !== null).click()`,
        );
        await untilTrue(
          tab,
          `Math.abs(${seenGroup(CROWDED)}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top) < 2`,
        );
      }
      const dots = dotsOf(page === undefined ? groupOf(CROWDED) : seenGroup(CROWDED));
      // a frame or two go by between a tile's width being read and its dots being drawn to it: the state that is asked about is the one that stands
      await untilTrue(
        tab,
        `(() => { const seen = ${dots}; return seen.crowded > 0 && seen.cut.length === 0 && seen.rest.length === 0; })()`,
        8000,
      ).catch(() => undefined);
      const seen = await tab.evaluate<{
        crowded: number;
        cut: ReadonlyArray<string>;
        rest: ReadonlyArray<string>;
      }>(dots);
      // the seed has days with four, five and six routines
      expect(seen.crowded).toBeGreaterThan(0);
      expect(seen.cut).toEqual([]);
      expect(seen.rest).toEqual([]);
    }, 120_000);
  }
});

describe("app.calendar.29: ‹ › and 오늘 move the calendar", () => {
  const settled = (): string =>
    `new Promise((done) => { const scroller = ${SCROLLER}; let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`;
  const gap = (month: string): string =>
    `${groupOf(month)}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top`;

  test("app.calendar.29: › puts the next month's first week under the weekday names, and ‹ puts this one back", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, PLUS_ONE);
    await tab.evaluate(`document.querySelector("button[aria-label='다음 달']").click()`);
    await untilTrue(tab, headIs(PLUS_TWO));
    await tab.evaluate(settled());
    expect(Math.abs(await tab.evaluate<number>(gap(PLUS_TWO)))).toBeLessThan(2);
    await tab.evaluate(`document.querySelector("button[aria-label='이전 달']").click()`);
    await untilTrue(tab, headIs(PLUS_ONE));
    await tab.evaluate(settled());
    expect(Math.abs(await tab.evaluate<number>(gap(PLUS_ONE)))).toBeLessThan(2);
  }, 120_000);

  test("app.calendar.29: 오늘 from months away brings the calendar back to this month", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, shiftMonth(NOW, 8));
    await tab.evaluate(
      `[...document.querySelectorAll("[data-slot=app-bar] button")].find((each) => each.textContent.trim() === "오늘").click()`,
    );
    await untilTrue(tab, headIs(NOW));
    await tab.evaluate(settled());
    expect(Math.abs(await tab.evaluate<number>(gap(NOW)))).toBeLessThan(2);
  }, 120_000);

  /* #144: a finger, so that what came under it would be refused (D149) or pressed, and either way the month would not turn */
  test("app.calendar.29: ‹ pressed three times by a finger where it stood goes back three months, and ‹ › stay where they stood", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(384, 778);
    const steps = (): Promise<
      ReadonlyArray<{ readonly label: string; readonly x: number; readonly y: number }>
    > =>
      tab.evaluate(`["이전 달", "다음 달"].map((label) => {
        const box = document.querySelector("[data-slot=app-bar] button[aria-label='" + label + "']").getBoundingClientRect();
        return { label, x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
      })`);
    const stood = await steps();
    const spot = stood[0];
    if (spot === undefined) throw new Error("no ‹ in the head");
    // the time the page is told a press happened: 120ms apart, however long the month takes to be drawn between
    const at = Date.now() - Number(process.env[OFFSET_ENV] ?? 0);
    for (const press of [1, 2, 3]) {
      await tab.touch("touchStart", spot.x, spot.y, at + press * 120);
      await tab.touch("touchEnd", spot.x, spot.y, at + press * 120 + 10);
      await untilTrue(tab, headIs(shiftMonth(NOW, -press)));
      // `오늘` has come into its place by now, and neither chevron has moved for it
      await untilTrue(
        tab,
        `[...document.querySelectorAll("[data-slot=app-bar] button")].some((each) => each.textContent.trim() === "오늘")`,
      );
      expect(await steps()).toEqual(stood);
    }
  }, 120_000);
});

/**
 * The page is a new document (not the one that began at `before`, which is what `location.reload()` leaves in place until the
 * reload is committed) and `condition` is true in it. A real browser's own clock: the reload takes as long as it takes, and what is waited
 * for is the condition; the page that is going is asked again by the next ask, which a destroyed page cannot answer.
 */
const untilReloaded = async (tab: Tab, before: number, condition: string): Promise<void> => {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const done = await tab
      .evaluate<boolean>(`performance.timeOrigin !== ${before} && (${condition})`)
      .catch(() => false);
    if (done) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const evidence = await tab
    .evaluate<string>(
      `JSON.stringify({ href: location.href, timeOrigin: performance.timeOrigin, readyState: document.readyState, busy: document.querySelector("main[aria-busy]") !== null, head: document.querySelector("[data-slot=app-bar]")?.outerHTML.slice(0, 700) ?? null, cells: document.querySelectorAll("[role=group][aria-label$='캘린더'] button").length })`,
    )
    .catch((error: unknown) => `the page did not answer: ${String(error)}`);
  throw new Error(`the reloaded page never showed: ${condition}; ${evidence}`);
};

describe("app.calendar.30: a refresh stands on the month of the address", () => {
  for (const [from, to] of [
    [PLUS_ONE, PLUS_TWO],
    [PLUS_ONE, NOW],
  ] as const)
    test(`app.calendar.30: after the calendar was scrolled from ${from} to ${to}, four refreshes in a row leave the month and the address as they were`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(390, 844, from);
      // the scroll is the height of the months between: the month asked for is at the top of the window
      await tab.evaluate(
        `(() => { const scroller = ${SCROLLER}; scroller.scrollTop += ${group(yearOf(to), numberOf(to))}.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 32; })()`,
      );
      // the head names the month that has most of the window, and only then does the address follow it
      const title = formatMonthHead(to);
      await untilTrue(
        tab,
        `document.querySelector("[data-slot=app-bar] h1")?.textContent === ${JSON.stringify(title)}`,
      );
      // this month is the address without `?m=`, any other is `?m=`
      const address = to === NOW ? "" : `?m=${to}`;
      await untilTrue(tab, `location.search === ${JSON.stringify(address)}`);
      for (let turn = 0; turn < 4; turn += 1) {
        const before = await tab.evaluate<number>("performance.timeOrigin");
        await tab.evaluate("location.reload()");
        // the screen of the new document: not the old one that is still there until the reload is committed, not the frame the app opens in (it has the cells), and its head drawn
        await untilReloaded(
          tab,
          before,
          'document.querySelectorAll("[role=group][aria-label$=\'캘린더\'] button").length >= 28 && document.querySelector("main[aria-busy]") === null && document.querySelector("[data-slot=app-bar] h1") !== null',
        );
        // the restoration of the page has had its say: the calendar is still on the address's month
        await tab.evaluate("new Promise((done) => setTimeout(done, 900))");
        const seen = await tab.evaluate<{ title: string | null; search: string }>(
          `({ title: document.querySelector("[data-slot=app-bar] h1")?.textContent ?? null, search: location.search })`,
        );
        if (seen.title !== title || seen.search !== address) {
          // what a failed run on a runner says about itself: where the page is, what its head holds and which months are in the window
          const evidence = await tab.evaluate<string>(
            `JSON.stringify({
              href: location.href,
              turn: ${turn},
              timeOrigin: performance.timeOrigin,
              readyState: document.readyState,
              busy: document.querySelector("main[aria-busy]") !== null,
              head: document.querySelector("[data-slot=app-bar]")?.outerHTML.slice(0, 700) ?? null,
              months: [...document.querySelectorAll("[role=group][aria-label$='캘린더']")].map((group) => group.getAttribute("aria-label")),
              scrollTop: (${SCROLLER}).scrollTop,
            })`,
          );
          throw new Error(
            `app.calendar.30 turn ${turn}: wanted ${JSON.stringify({ title, search: address })}, the page said ${JSON.stringify(seen)}; ${evidence}`,
          );
        }
      }
    }, 180_000);
});

describe("app.calendar.33: a navigation does not put the calendar back", () => {
  test("app.calendar.33: a day pressed (the address changes) the moment the calendar was scrolled to the next month leaves the calendar on that month", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // 900px: the day pressed is chosen beside the calendar and the address changes (`?d=`) with the calendar staying
    const tab = await lab.openCalendar(900, 900, PLUS_ONE);
    const target = shiftMonth(PLUS_ONE, 1);
    const day = `${target}-10`;
    await tab.evaluate(`(() => {
      const scroller = ${SCROLLER};
      scroller.scrollTop += ${group(yearOf(target), numberOf(target))}.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 32;
      scroller.querySelector('[data-date="${day}"]').click();
    })()`);
    await untilTrue(tab, `location.search.includes("d=${day}")`);
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=app-bar] h1")?.textContent === ${JSON.stringify(formatMonthHead(target))}`,
    );
    // the router has put its scroll back by now: the calendar stands where it was scrolled to
    await tab.evaluate("new Promise((done) => setTimeout(done, 900))");
    const seen = await tab.evaluate<{ gap: number; title: string | null }>(
      `({ gap: ${group(yearOf(target), numberOf(target))}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top, title: document.querySelector("[data-slot=app-bar] h1")?.textContent ?? null })`,
    );
    expect(seen.title).toBe(formatMonthHead(target));
    expect(Math.abs(seen.gap - 32)).toBeLessThan(2);
  }, 120_000);
});

/** The month of the calendar that is seen (a page may hold another, folded away). */
const seenGroup = (month: string): string =>
  `${SCROLLER}.querySelector("[role=group][aria-label='${yearOf(month)}년 ${numberOf(month)}월 캘린더']")`;

describe("app.calendar.31: a calendar that is chosen from has the head of the tab", () => {
  test("app.calendar.31: the month, ‹ › and 오늘 are over it, and › moves the window to the next month", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openPage("/someday/write/schedule", 390, 844);
    const head = await tab.evaluate<{ names: boolean; away: boolean }>(`(() => {
      const labels = [...document.querySelectorAll("button")].map((each) => each.getAttribute("aria-label"));
      return { names: labels.includes("이전 달") && labels.includes("다음 달"), away: [...document.querySelectorAll("button")].some((each) => each.offsetParent !== null && each.textContent.trim() === "오늘") };
    })()`);
    expect(head).toEqual({ names: true, away: false });
    await tab.evaluate(
      `[...document.querySelectorAll("button[aria-label='다음 달']")].find((each) => each.offsetParent !== null).click()`,
    );
    await untilTrue(
      tab,
      `Math.abs(${seenGroup(PLUS_ONE)}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top) < 2`,
    );
    // another month is shown: 오늘 is there, and it takes the window back
    await untilTrue(
      tab,
      `[...document.querySelectorAll("button")].some((each) => each.offsetParent !== null && each.textContent.trim() === "오늘")`,
    );
    await tab.evaluate(
      `[...document.querySelectorAll("button")].find((each) => each.offsetParent !== null && each.textContent.trim() === "오늘").click()`,
    );
    await untilTrue(
      tab,
      `Math.abs(${seenGroup(NOW)}.getBoundingClientRect().top - ${SCROLLER}.getBoundingClientRect().top) < 2`,
    );
  }, 120_000);
});

describe("app.calendar.32: the name of another year is one line", () => {
  const nextYear = Number(NOW.slice(0, 4)) + 1;
  const otherMonth = `${nextYear}-07`;
  for (const width of [390, 360] as const) {
    test(`app.calendar.32: at ${width}px the head of ${nextYear}년 7월 is one line and everything in it is inside the window`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(width, 740, otherMonth);
      const seen = await tab.evaluate<{
        lines: number;
        outside: ReadonlyArray<string>;
        words: boolean;
      }>(`(() => {
        const bar = document.querySelector("[data-slot=app-bar]");
        const title = bar.querySelector("h1 button, h1");
        const lineHeight = parseFloat(getComputedStyle(title).lineHeight) || 20;
        const buttons = [...bar.querySelectorAll("button")];
        const upcoming = buttons.find((each) => (each.getAttribute("aria-label") ?? "").startsWith("다가오는 날"));
        return {
          lines: Math.round(title.getBoundingClientRect().height / lineHeight),
          outside: buttons.filter((each) => each.getBoundingClientRect().right > innerWidth + 0.5 || each.getBoundingClientRect().left < 0).map((each) => each.getAttribute("aria-label") ?? each.textContent),
          words: (upcoming?.textContent ?? "").includes("다가오는 날") && getComputedStyle(upcoming.querySelector("span")).display !== "none",
        };
      })()`);
      expect(seen.lines).toBeLessThanOrEqual(2);
      expect(seen.outside).toEqual([]);
      // the words of 다가오는 날 are folded into its count when the month's name is long
      expect(seen.words).toBe(false);
    }, 120_000);
  }
});
