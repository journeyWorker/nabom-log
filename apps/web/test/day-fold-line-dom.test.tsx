// @vitest-environment jsdom
/**
 * The line that stands over the axis once the band of what has no time has gone by: what of the band is still to do
 * (the routines not stuck with their circles, the plans not done), the count only when nothing is left, and the press
 * that takes the day back to the band.
 */
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays } from "~/shared/lib/dates.ts";
import { openApp, serverIs, theDayAsDrawn, useApp, within } from "./support/dom.tsx";
import {
  dayAt,
  dayHolds,
  past,
  plan,
  scenario,
  today,
  daysOpenAsTimetable,
} from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

scenario(
  "app.day.09",
  "the day is one scroll with the band over the axis: it opens on the axis past the band, whose line stands over it with what is done, pressing the line is back at the band, and what was written in the band stays",
  async () => {
    dayHolds(past, [
      plan(past, "빨래", { category: "todo", outcome: "done" }),
      plan(past, "청소", { category: "todo" }),
      plan(past, "회의", { when: { kind: "timed", start: "09:00", end: "10:00" } }),
    ]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    const line = await within(day).findByRole("textbox", { name: m.day_add() });
    await user.type(line, "쓰는 중");
    // one scroll holds both: the band and the axis are in it, the band first
    const band = scroller.querySelector("[data-slot=untimed-band]") as HTMLElement;
    const axis = scroller.querySelector("[data-slot=time-axis]") as HTMLElement;
    expect(band.compareDocumentPosition(axis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // the day opens on the axis, not at the head of the band
    expect(scroller.scrollTop).toBeGreaterThan(0);
    // the line says what of the band is still to do: the plan not done (and the routines not stuck before it), not the count
    const passed = await within(scroller).findByRole("button", {
      name: new RegExp(`청소 ${m.day_fold_expand()}$`),
    });
    expect(passed.textContent).not.toContain("빨래");
    expect(passed.closest("[data-slot=passed-line]")).not.toBeNull();
    // the band is not hidden or shut by it: nothing in it is inert, and it is the same line with what was typed
    expect(band.closest("[inert]")).toBeNull();
    expect(line.isConnected).toBe(true);
    expect((line as HTMLInputElement).value).toBe("쓰는 중");
    await user.click(passed);
    expect(
      (within(day).getByRole("textbox", { name: m.day_add() }) as HTMLInputElement).value,
    ).toBe("쓰는 중");
  },
);

scenario(
  "app.day.22",
  "a day with routines and nothing without a time folds to a line of the routines alone",
  async () => {
    serverIs({
      seed: (state) => {
        state.items = [];
        state.series = [];
      },
    });
    const { user } = await openApp("/day");
    const day = await theDayAsDrawn(today);
    await within(day).findByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) });
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    // the routines not stuck, each its circle and its name, and how many are left: no count of what is done of the plans with no time
    const folded = await within(scroller).findByRole("button", {
      name: new RegExp(`책 읽기.* ${m.day_fold_expand()}$`),
    });
    expect(folded.querySelector("[data-slot=routine-circle]")).not.toBeNull();
    expect(folded.textContent).not.toContain(m.day_fold_untimed({ done: 0, total: 0 }));
    const circles = folded.querySelectorAll("[data-slot=routine-circle]").length;
    expect(folded.textContent?.startsWith(m.day_fold_left_routines({ count: circles }))).toBe(true);
    await user.click(folded);
  },
);

scenario(
  "app.day.28",
  "the line over the axis counts as the date line does: a bonus sticker is in neither the total nor the done, and the line is drawn as a button with the word 펼치기",
  async () => {
    // a plan of a later day done today is the bonus sticker (`dayHolds` puts every plan on the day: this one is put on its own)
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          plan(today, "방 정리", { category: "todo" }),
          plan(today, "빨래", { category: "todo", outcome: "done", doneOn: today }),
          plan(addDays(today, 5), "책 30쪽", { category: "todo", outcome: "done", doneOn: today }),
        ] as never;
      },
    });
    await openApp("/day");
    const day = await theDayAsDrawn(today);
    // (the line says what is left, the routines first: the open plan, and neither the done one nor the bonus sticker)
    const line = await within(day).findByRole("button", {
      name: new RegExp(`방 정리 ${m.day_fold_expand()}$`),
    });
    expect(line.textContent).not.toContain("빨래");
    expect(line.textContent).not.toContain("책 30쪽");
    // the date line counts them, a bonus sticker in neither the total nor the done but apart
    expect(
      await within(day).findByText(
        `${m.day_summary_done({ total: 2, done: 1 })} · ${m.day_summary_bonus({ count: 1 })}`,
      ),
    ).toBeTruthy();
    // drawn as what it is: a surface and the ink of the text, with the word that says what it does (a chevron is for the month and the week)
    expect(line.className).toContain("bg-tile");
    expect(line.className).toContain("text-foreground");
    expect(line.className).not.toContain("text-muted-foreground");
    expect(line.textContent).toContain(m.day_fold_expand());
    expect(line.querySelector("svg")).toBeNull();
  },
);
