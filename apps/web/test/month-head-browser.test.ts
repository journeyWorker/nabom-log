/**
 * The head of a month of another year, in a real Chrome over the mock server (`support/day-lab.ts`): the month is
 * named as large as this year's months are, with the year beside it in small quiet letters, so going from `12월` to
 * `2027년 1월` changes no size, and it is one line in the tightest head, its controls in the window (C-13 of the design
 * review of 2026.12.02-7, round 2).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** A month of next year, whatever day the test runs on: its head carries its year. */
const OTHER = shiftMonth(monthOf(todayOf()), 12);

interface Head {
  /** The size the month is named in, and this year's (`text-display`). */
  readonly size: string;
  readonly display: string;
  /** The year: smaller than the month, and in the quiet ink. */
  readonly yearSmaller: boolean;
  readonly yearQuiet: boolean;
  readonly lines: number;
  /** What of the head stands out of the window, or over the name. */
  readonly outside: ReadonlyArray<string>;
  readonly overName: ReadonlyArray<string>;
}

const READ = `(() => {
  const bar = document.querySelector("main [data-slot=app-bar]");
  const title = bar.querySelector("h1");
  const year = [...title.querySelectorAll("span")].find((each) => /년$/.test(each.textContent.trim()));
  const probe = document.createElement("span");
  probe.className = "text-display text-muted-foreground";
  document.body.append(probe);
  const display = getComputedStyle(probe).fontSize;
  const quiet = getComputedStyle(probe).color;
  probe.remove();
  const name = title.getBoundingClientRect();
  const buttons = [...bar.querySelectorAll("button, a")].filter((each) => !title.contains(each) && each.getBoundingClientRect().width > 0);
  return {
    size: getComputedStyle(title).fontSize,
    display,
    yearSmaller: year !== undefined && parseFloat(getComputedStyle(year).fontSize) < parseFloat(getComputedStyle(title).fontSize),
    yearQuiet: year !== undefined && getComputedStyle(year).color === quiet,
    lines: Math.round(name.height / parseFloat(getComputedStyle(title).lineHeight)),
    outside: buttons.filter((each) => each.getBoundingClientRect().right > innerWidth + 0.5 || each.getBoundingClientRect().left < 0).map((each) => each.getAttribute("aria-label") ?? each.textContent),
    overName: buttons.filter((each) => each.getBoundingClientRect().left < name.right - 0.5).map((each) => each.getAttribute("aria-label") ?? each.textContent),
  };
})()`;

describe("app.calendar.42: a month of another year is named as large as this year's, its year small beside it", () => {
  for (const tab of ["calendar", "growth", "album"] as const)
    for (const width of [360, 390] as const)
      test(`app.calendar.42: at ${width}px the head of /${tab} for ${OTHER} names the month at the display size, the year small and quiet, on one line`, async () => {
        if (lab === undefined) throw new Error("the lab did not start");
        const page = await lab.openWhen(
          `/${tab}?m=${OTHER}`,
          width,
          740,
          `document.querySelector("main:not([aria-busy]) [data-slot=app-bar] h1")?.textContent.includes("${OTHER.slice(0, 4)}년") === true`,
        );
        await untilTrue(page, "document.fonts.status === 'loaded'");
        const head = await page.evaluate<Head>(READ);
        expect(head.size).toBe(head.display);
        expect(head.yearSmaller).toBe(true);
        expect(head.yearQuiet).toBe(true);
        expect(head.lines).toBe(1);
        expect(head.outside).toEqual([]);
        expect(head.overName).toEqual([]);
      }, 120_000);
});

/**
 * This month's head, edges as px in from the head's right end, but the name's, from its left. `over`: what overlaps the
 * one before it in the row. `pressed`: a press at the end of the name's words is the name's.
 */
const ROW = `(() => {
  const bar = document.querySelector("main [data-slot=app-bar]");
  const head = bar.getBoundingClientRect();
  const words = bar.querySelector("h1 span").getBoundingClientRect();
  const box = (selector) => bar.querySelector(selector).getBoundingClientRect();
  const from = (each) => [Math.round(head.right - each.left), Math.round(head.right - each.right)];
  const status = box("[data-slot=status-slot] button");
  const upcoming = box("button[aria-label^='다가오는 날']");
  const row = [words, status, upcoming, box("[data-slot=month-steps]")];
  return {
    name: Math.round(words.left - head.left),
    status: [Math.round(status.width), Math.round(upcoming.left - status.right)],
    upcoming: from(upcoming)[1],
    steps: from(box("[data-slot=month-steps]")),
    prev: from(box("button[aria-label='이전 달']")),
    next: from(box("button[aria-label='다음 달']")),
    buttons: bar.querySelectorAll("button").length,
    over: row.slice(1).flatMap((each, at) => (each.left < row[at].right - 0.5 ? [at + 1] : [])),
    pressed: document.elementFromPoint(words.right - 1, words.top + words.height / 2)?.closest("h1") != null,
  };
})()`;

/* #144: with no `오늘`, this month's head is as it was before `오늘` moved left of `‹ ›`: no place is held for it */
describe("this month's head holds no place for `오늘`, and its name is whole beside a status", () => {
  for (const width of [360, 384] as const)
    test(`at ${width}px with no connection, the name, the status, \`다가오는 날\` and the steps stand where they stand without \`오늘\``, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const page = await lab.openCalendar(width, 740);
      await page.offline(true);
      await untilTrue(
        page,
        `document.querySelector("main [data-slot=status-slot] button") !== null`,
      );
      await untilTrue(page, "document.fonts.status === 'loaded'");
      expect(await page.evaluate(ROW)).toEqual({
        name: 20,
        status: [44, 0],
        upcoming: 102,
        steps: [102, 8],
        prev: [100, 56],
        next: [54, 10],
        // the name, the status, \`다가오는 날\`, \`‹\`, \`›\`
        buttons: 5,
        over: [],
        pressed: true,
      });
      await page.offline(false);
      await page.close();
    }, 120_000);
});
