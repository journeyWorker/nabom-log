// @vitest-environment jsdom
/**
 * A calendar that a day is chosen from opens with the week of the chosen day (or of today) at the top of its window, so
 * the weeks after it are in sight (critic C-13): opened on the last day of a month it shows the next month's first week,
 * not a month of days that cannot be chosen with the one that can at its foot.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { queryClient } from "~/app/query-client.ts";
import {
  firstDayOf,
  formatMonthHead,
  monthOf,
  partsOf,
  todayOf,
  weekdayOf,
  type LocalDate,
} from "~/shared/lib/dates.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { useApp, waitFor } from "./support/dom.tsx";

useApp();

/** The line of a month's name over its weeks, a chosen-from calendar's tile, and the gap between two weeks (`months.ts`). */
const LABEL = 32;
const TILE = 72;
const GAP = 3;
const WINDOW = 412;

const cellOf = (date: LocalDate): HTMLElement => {
  const cell = document.querySelector<HTMLElement>(`[data-date="${date}"]`);
  if (cell === null) throw new Error(`${date} is not drawn`);
  return cell;
};

/** Where the week of `date` begins in the strip of months: its month's place, the month's name, and the weeks above it. */
const weekTop = (date: LocalDate): number => {
  const block = cellOf(date).closest<HTMLElement>("div[style*='position: absolute']");
  if (block === null) throw new Error(`${date} stands in no month`);
  const row = Math.floor((weekdayOf(firstDayOf(monthOf(date))) + partsOf(date).day - 1) / 7);
  return Number.parseFloat(block.style.top) + LABEL + row * (TILE + GAP);
};

const scrollerOf = (date: LocalDate): HTMLElement => {
  const scroller = cellOf(date).closest<HTMLElement>(".overflow-y-auto");
  if (scroller === null) throw new Error("the calendar has no window");
  return scroller;
};

const open = (props: { readonly selected?: LocalDate; readonly min: LocalDate }) =>
  render(
    <QueryClientProvider client={queryClient}>
      <DayCalendar
        mode="day"
        selected={props.selected}
        min={props.min}
        onSelect={() => undefined}
      />
    </QueryClientProvider>,
  );

describe("a calendar that a day is chosen from, opened", () => {
  test("on the last day of a month (11/30, the earliest that can be chosen): its week is at the top and the next month's first week is in the window", async () => {
    open({ selected: "2026-11-30", min: "2026-11-30" });
    await waitFor(() => expect(cellOf("2026-12-01")).toBeTruthy());
    const top = scrollerOf("2026-11-30").scrollTop;
    expect(top).toBe(weekTop("2026-11-30"));
    // the first week of December is whole in the window
    expect(weekTop("2026-12-01") + TILE).toBeLessThanOrEqual(top + WINDOW);
    // the head names the chosen day's month, and the chosen day is marked
    expect(document.querySelector("p[aria-live=polite]")?.textContent).toBe(
      formatMonthHead("2026-11"),
    );
    expect(cellOf("2026-11-30").className).toContain("selected-mark");
  });

  test("with no day chosen: today's week is at the top", async () => {
    const today = todayOf();
    open({ min: today });
    await waitFor(() => expect(cellOf(today)).toBeTruthy());
    expect(scrollerOf(today).scrollTop).toBe(weekTop(today));
  });
});
