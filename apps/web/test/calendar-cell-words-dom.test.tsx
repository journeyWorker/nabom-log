// @vitest-environment jsdom
/**
 * What a calendar's cell says and draws, round 2 of the design review of 2026.12.02-7 (critic C-3, C-5, C-6, C-7):
 * a cell's name counts the plans and says the ones done only when there are some and the day has come; a wide cell
 * writes as many titles as its height holds, and what is left is `+N개`; a narrow tile gives its room to the plans before
 * the routines' dots, and a week with no band keeps no lane; the date line of a day ahead counts what is planned and says
 * nothing of what was done.
 */
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, monthOf, partsOf, todayOf } from "~/shared/lib/dates.ts";
import type { Band } from "~/widgets/day-calendar/model/bands.ts";
import { lanesOn } from "~/widgets/day-calendar/model/bands.ts";
import { tileFit, type TileMarks } from "~/widgets/day-calendar/model/slots.ts";
import {
  device,
  openApp,
  serverIs,
  theDayAsDrawn,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { plan } from "./support/day-world.ts";

useApp();

const today = todayOf();
/** Two days that are surely ahead and in this month or the next: the calendar is opened on their month. */
const ahead = addDays(today, 2);
const { month: aheadMonth, day: aheadDay } = partsOf(ahead);

const accountHolds = (items: ReadonlyArray<PlanItemState>): void => {
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [...items] as never;
    },
  });
};

const cellOf = async (date: string): Promise<HTMLElement> => {
  let found: HTMLElement | null = null;
  await waitFor(
    () => {
      found = document.querySelector<HTMLElement>(`[data-date="${date}"]`);
      expect(found?.closest("[aria-busy=false]")).not.toBeNull();
    },
    { timeout: 8000 },
  );
  if (found === null) throw new Error(`no cell of ${date}`);
  return found;
};

describe("app.calendar.38: the name of a cell says what was done only when something was and the day has come", () => {
  test("app.calendar.38: a day gone by with one of two done says 해낸 일정 1개; one with none done and a day ahead say only the plans", async () => {
    const before = addDays(today, -1);
    const longBefore = addDays(today, -2);
    accountHolds([
      plan(before, "병원", { outcome: "done", doneOn: before } as Partial<PlanItemState>),
      plan(before, "미용실"),
      plan(longBefore, "은행"),
      plan(ahead, "치과"),
    ]);
    device.viewport(390, 844);
    await openApp(`/calendar?m=${monthOf(ahead)}`);
    const { month, day } = partsOf(before);
    const done = await cellOf(before);
    if (monthOf(before) === monthOf(ahead))
      expect(done.getAttribute("aria-label")).toBe(
        `${m.calendar_cell_label({ month, day, count: 2 })}, ${m.calendar_cell_done({ count: 1 })}`,
      );
    const coming = await cellOf(ahead);
    expect(coming.getAttribute("aria-label")).toBe(
      m.calendar_cell_label({ month: aheadMonth, day: aheadDay, count: 1 }),
    );
    if (monthOf(longBefore) === monthOf(ahead)) {
      const { month: lm, day: ld } = partsOf(longBefore);
      expect((await cellOf(longBefore)).getAttribute("aria-label")).toBe(
        m.calendar_cell_label({ month: lm, day: ld, count: 1 }),
      );
    }
  });
});

describe("app.calendar.39: a wide cell writes the titles its height holds, and +N개 for the rest", () => {
  test("app.calendar.39: three plans are three titles and no +N; eight are the titles that fit and +N개 for the others", async () => {
    const eight = ["가", "나", "다", "라", "마", "바", "사", "아"];
    accountHolds([
      ...["병원", "미용실", "은행"].map((title) => plan(ahead, title)),
      ...eight.map((title) => plan(addDays(ahead, 7), title)),
    ]);
    device.viewport(1440, 900);
    await openApp(`/calendar?m=${monthOf(ahead)}`);
    const three = await cellOf(ahead);
    await waitFor(() => expect(three.textContent).toContain("은행"));
    expect(three.textContent).toContain("병원");
    expect(three.textContent).not.toMatch(/\+\d/);
    if (monthOf(addDays(ahead, 7)) === monthOf(ahead)) {
      const many = await cellOf(addDays(ahead, 7));
      await waitFor(() => expect(many.textContent).toMatch(/\+\d+개/));
      const written = eight.filter((title) => many.textContent?.includes(title)).length;
      const more = Number(/\+(\d+)개/.exec(many.textContent ?? "")?.[1]);
      expect(written + more).toBe(8);
    }
    // the height a wide tile of the calendar tab has at 1440 (145px) with the routines' line holds four titles
    expect(tileFit(145, marks({ dots: true })).lines).toBe(4);
    expect(m.calendar_more_places({ count: 1 })).toBe("+1개");
  });
});

/** A tile's marks: a day with plans, and none of the other marks but the ones given. */
const marks = (given: Partial<TileMarks>): TileMarks => ({
  places: true,
  dots: false,
  trace: false,
  photo: false,
  faceLine: false,
  lanes: 0,
  ...given,
});

describe("app.calendar.40: a narrow tile gives its room to the plans before the routines", () => {
  test("app.calendar.40: a 72px tile with a face under its number and a band's lane draws a line of places first, then the dots in the room left; the face's line does not fit", () => {
    // number 28, lane 8, places 22: 14 are left, under the 20 of the face's line and enough for the dots' 14
    expect(tileFit(72, marks({ dots: true, faceLine: true, lanes: 1 }))).toEqual({
      places: 2,
      lines: 1,
      face: false,
      dots: true,
      trace: false,
      photo: false,
    });
    // with no plan, the face and the dots have the room
    expect(
      tileFit(72, marks({ places: false, dots: true, faceLine: true, lanes: 1 })),
    ).toMatchObject({
      places: 0,
      face: true,
      dots: true,
    });
  });

  test("app.calendar.40: a week whose days no band crosses keeps no lane, though the month has a band", () => {
    const band: Band = {
      key: "b",
      category: "appointment",
      done: false,
      from: "2026-12-14",
      to: "2026-12-15",
      lane: 0,
    };
    // 12/1 is a Tuesday of the week of 11/29..12/5; the band is in the week of 12/13..12/19
    expect(lanesOn([band], "2026-12-01", 2)).toBe(0);
    expect(lanesOn([band], "2026-12-19", 2)).toBe(1);
    expect(lanesOn([band], "2026-12-15", 0)).toBe(0);
  });
});

describe("app.calendar.41: the date line of a day ahead counts what is planned", () => {
  test("app.calendar.41: a day ahead with two plans says 계획한 일 2개 and nothing of what was done", async () => {
    accountHolds([plan(ahead, "병원"), plan(ahead, "미용실")]);
    device.viewport(390, 844);
    await openApp(`/day/${ahead}`);
    const day = await theDayAsDrawn(ahead);
    expect(await within(day).findByText(m.day_summary_planned({ total: 2 }))).toBeTruthy();
    expect(day.textContent).not.toContain(m.day_summary_done({ total: 2, done: 0 }));
  });
});
