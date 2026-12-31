// @vitest-environment jsdom
/**
 * Turning the calendar's month (‹ › and the swipe): a month the device already has is drawn whole in the frame the title
 * changes in, and a month it has not is drawn as the numbers first (the frame it already has), never as the month
 * before it with nothing on it. What a person sees is every look the page had between the press and the end, kept at
 * each change of the DOM.
 */
import type { PlanItemState } from "@nabom/domain";
import { act } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { formatMonthHead, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  openApp,
  screen,
  serverIs,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { onTestFinished } from "vite-plus/test";

// The 10th, and a December: the day on which the seed's plans fall on the 15th of this month, and a month whose next is
// of another year. The test holds on any day; this one is where it once did not (the clock goes on, only `Date` is set).
vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));

useApp();

const thisMonth = monthOf(todayOf());
const next = shiftMonth(thisMonth, 1);

const planOn = (on: string, title: string): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title,
    category: "appointment",
    placement: { kind: "date", on },
    outcome: "open",
    chainRoot: id,
    chainRootOn: on,
  } as PlanItemState;
};

/** What a person could read of the calendar at one moment. */
interface Look {
  /** The month in the header. */
  readonly title: string;
  /** The grids drawn, each as its month's label, whether it is waiting for its reads, and how many of its days hold a plan. */
  readonly grids: ReadonlyArray<string>;
}

const looksOfCalendar = (): ReadonlyArray<Look> => {
  const looks: Array<Look> = [];
  const sample = (): void => {
    const title = document.querySelector("h1")?.textContent ?? "";
    const grids = [...document.querySelectorAll("[role=group][aria-label$='캘린더']")].map(
      (grid) => {
        const planned = grid.querySelectorAll("[aria-label*='일정 ']").length;
        const busy = grid.getAttribute("aria-busy") === "true";
        return `${grid.getAttribute("aria-label")}|${busy ? "busy" : "read"}|${planned}`;
      },
    );
    const last = looks[looks.length - 1];
    if (last === undefined || last.title !== title || last.grids.join() !== grids.join())
      looks.push({ title, grids });
  };
  const observer = new MutationObserver(sample);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
  });
  sample();
  onTestFinished(() => observer.disconnect());
  return looks;
};

/** The days of the month's grid that hold a plan (the day beside the calendar, from 600px, has labels of its own). */
const countPlanned = (month: string): number =>
  document
    .querySelector(`[role=group][aria-label='${gridOf(month)}']`)
    ?.querySelectorAll("[aria-label*='일정 ']").length ?? 0;

const seed = (state: { items: Array<PlanItemState>; series: Array<unknown> }): void => {
  // the mock server's own rule for the day after today is a second plan on the 15th when today is the 14th
  state.series = [];
  state.items.push(planOn(`${thisMonth}-05`, "이번 달 치과"), planOn(`${next}-15`, "다음 달 치과"));
};

/**
 * The month asked for is on the screen as the person reads it: its title, its grid read (not waiting), and its plans.
 * What the test then says about every look between the press and here is about a screen that has arrived, not about
 * the first 600ms of one that has not.
 */
const untilDrawn = (month: string, planned: number) =>
  waitFor(
    () => {
      expect(document.querySelector("h1")?.textContent).toBe(formatMonthHead(month));
      expect(
        [...document.querySelectorAll("[role=group][aria-label$='캘린더']")].map(
          (grid) =>
            `${grid.getAttribute("aria-label")}|${grid.getAttribute("aria-busy") === "true" ? "busy" : "read"}|${grid.querySelectorAll("[aria-label*='일정 ']").length}`,
        ),
      ).toContain(`${gridOf(month)}|read|${planned}`);
    },
    { timeout: 10_000 },
  );

const gridOf = (month: string): string =>
  m.calendar_grid_label({ year: Number(month.slice(0, 4)), month: Number(month.slice(5)) });

/**
 * The plan that the seed function adds to the next month (the 15th), looked for in the next month's own grid: the mock
 * server's seed has plans on the days after today, and on the 10th and 11th of a month one of them is on the 15th of
 * this month, which is still on the screen until the next month's grid takes its place.
 */
const nextMonthsPlan = (options?: { timeout: number }): Promise<HTMLElement> =>
  screen
    .findByRole("group", { name: gridOf(next) })
    .then((grid) => within(grid).findByRole("button", { name: /15일, 일정 1개/ }, options));

describe("the calendar turns to a month the device has", () => {
  test("the title and the whole grid change together, and no grid with nothing on it is drawn between", async () => {
    serverIs({ seed });
    const { user } = await openApp("/calendar");
    await screen.findByRole("group", { name: gridOf(thisMonth) });
    await waitFor(() => {
      expect(document.querySelectorAll("[aria-label*='일정 ']").length).toBeGreaterThan(0);
    });
    const nextButton = () => screen.getByRole("button", { name: m.common_next_month() });
    const prevButton = () => screen.getByRole("button", { name: m.common_prev_month() });
    // the next month is read once, so the device has it from here on
    await user.click(nextButton());
    await nextMonthsPlan();
    await settle(400);
    const planned = countPlanned(next);
    await user.click(prevButton());
    await untilDrawn(thisMonth, countPlanned(thisMonth));
    await settle(400);

    const looks = looksOfCalendar();
    await user.click(nextButton());
    await untilDrawn(next, planned);

    const nextTitle = formatMonthHead(next);
    const shown = looks.map(
      (look) => `${look.title} :: ${look.grids.length === 0 ? "-" : look.grids.join(" ; ")}`,
    );
    // every look with the new title has the new month whole, and no month that has plans is drawn read with none (the months are one scroll: the next was drawn before it was turned to)
    for (const look of looks) {
      if (look.title !== nextTitle) continue;
      expect(look.grids, shown.join("\n")).toContain(`${gridOf(next)}|read|${planned}`);
    }
    for (const look of looks)
      for (const grid of look.grids)
        if (grid.startsWith(gridOf(next)) || grid.startsWith(gridOf(thisMonth)))
          expect(grid, shown.join("\n")).not.toMatch(/\|read\|0$/);
  });
});

describe("the calendar turns to a month the device kept from an earlier launch", () => {
  test("the grid is whole from the first frame of the month, though the server is slow", async () => {
    serverIs({ seed });
    const first = await openApp("/calendar");
    await screen.findByRole("group", { name: gridOf(thisMonth) });
    await first.user.click(await screen.findByRole("button", { name: m.common_next_month() }));
    await nextMonthsPlan();
    const planned = countPlanned(next);
    await settle(800);

    const { user } = await openApp("/calendar");
    await screen.findByRole("group", { name: gridOf(thisMonth) });
    await settle(400);
    serverTakesTime(500);
    const looks = looksOfCalendar();
    await user.click(await screen.findByRole("button", { name: m.common_next_month() }));
    await untilDrawn(next, planned);

    const shown = looks.map((look) => `${look.title} :: ${look.grids.join(" ; ")}`);
    const ofNext = looks
      .flatMap((look) => look.grids)
      .filter((grid) => grid.startsWith(gridOf(next)));
    expect(ofNext, shown.join("\n")).not.toContain(`${gridOf(next)}|read|0`);
    expect(ofNext, shown.join("\n")).not.toContain(`${gridOf(next)}|busy|0`);
  });
});

describe("the calendar draws a month the device does not have", () => {
  test("the numbers are drawn waiting, not the month with nothing on it", async () => {
    serverIs({ seed });
    serverTakesTime(400);
    await openApp("/calendar");
    const looks = looksOfCalendar();
    await nextMonthsPlan({ timeout: 4000 });
    await settle(400);

    const shown = looks.map(
      (look) => `${look.title} :: ${look.grids.length === 0 ? "-" : look.grids.join(" ; ")}`,
    );
    const nextGrid = gridOf(next);
    // the months near the window are drawn with it: each is waiting until its reads are in, then it has its plan
    const ofNext = looks.flatMap((look) => look.grids).filter((grid) => grid.startsWith(nextGrid));
    expect(ofNext.at(-1)).toMatch(new RegExp(`\\|read\\|[1-9]`));
    expect(ofNext, shown.join("\n")).not.toContain(`${nextGrid}|read|0`);
  });
});

test.each(["/calendar", "/growth", "/album"])(
  "app.review.35: ‹ pressed again before the month it asked for is drawn goes on a month (%s)",
  async (path) => {
    await openApp(path);
    const previous = await screen.findByRole("button", { name: m.common_prev_month() });
    // both in one act: the second comes before the first move is drawn
    act(() => {
      previous.click();
      previous.click();
    });
    await waitFor(() => {
      expect(new URLSearchParams(window.location.search).get("m")).toBe(shiftMonth(thisMonth, -2));
    });
  },
);
