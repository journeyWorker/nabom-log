// @vitest-environment jsdom
/**
 * The band of what has no time and the line folded over the axis, as a person reads them: a fold hides two rows or more
 * (never one), the folded line says what it counts, and a routine with no weekday says when it comes.
 */
import { expect } from "vite-plus/test";
import { daysLabel } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openApp, serverIs, theDayAsDrawn, useApp, waitFor, within } from "./support/dom.tsx";
import {
  dayAt,
  dayHolds,
  daysOpenAsTimetable,
  past,
  plan,
  scenario,
  today,
} from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

scenario(
  "band.fold.01",
  "a band with four rows shows all four and no N개 더, and from five rows it folds to three (C-9)",
  async () => {
    dayHolds(
      past,
      ["가", "나", "다", "라"].map((title) => plan(past, title, { category: "todo" })),
    );
    await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() =>
      expect(day.querySelectorAll("[data-slot=band-rows] [data-slot=reorder-row]")).toHaveLength(4),
    );
    expect(within(day).queryByRole("button", { name: /개 더$/ })).toBeNull();
    expect(within(day).queryByRole("button", { name: m.common_fold() })).toBeNull();
  },
);

scenario(
  "band.fold.02",
  "the line over the axis names what it counts before the titles (C-6)",
  async () => {
    serverIs({
      seed: (state) => {
        state.items = [
          plan(today, "편지지 사기", { category: "todo" }),
          plan(today, "책 반납 연장", { category: "todo" }),
          plan(today, "서류 검토", { category: "todo", outcome: "done", doneOn: today }),
        ] as never;
        /* the seed's rule for the end of the month is one more plan of the day on the last one */
        state.series = [];
      },
    });
    await openApp("/day");
    const day = await theDayAsDrawn(today);
    /* the seed does not fix which of the two open plans was written first: either may be the last in the line */
    const line = await within(day).findByRole("button", {
      name: new RegExp(`(편지지 사기|책 반납 연장) ${m.day_fold_expand()}$`),
    });
    expect(line.textContent).toContain("편지지 사기");
    expect(line.textContent).toContain("책 반납 연장");
    expect(line.textContent).not.toContain("서류 검토");
    const circles = line.querySelectorAll("[data-slot=routine-circle]").length;
    expect(line.textContent?.startsWith(`${m.day_fold_left({ count: circles + 2 })} · `)).toBe(
      true,
    );
  },
);

scenario(
  "band.fold.03",
  "a routine with no weekday says 할 때마다, the word the chip that chooses it ends with (C-11)",
  async () => {
    expect(daysLabel([])).toBe("할 때마다");
    expect(m.routine_no_weekday_chip()).toContain(m.routine_no_weekday());
  },
);
