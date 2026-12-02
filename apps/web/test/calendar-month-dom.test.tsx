// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { layoutOf, tileFit, type TileMarks } from "~/widgets/day-calendar/model/slots.ts";
import { upcomingOf } from "~/features/upcoming-days/model/upcoming.ts";
import { addDays, monthOf, partsOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  device,
  openApp,
  screen,
  serverFailsReadsOf,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const month = monthOf(today);
const cellOf = async (day: number): Promise<HTMLElement> =>
  screen.findByRole("button", {
    name: new RegExp(`^(오늘, )?${partsOf(today).month}월 ${day}일`),
  });

describe("app.calendar.02: a press on a day", () => {
  test("app.calendar.02: under 600px it opens the day tab on that day", async () => {
    device.viewport(390, 844);
    const { user } = await openApp("/calendar");
    await user.click(await cellOf(26));
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${month}-26`));
  });

  test("app.calendar.02: from 600 to 839px the calendar has the whole width and a press opens the day tab", async () => {
    device.viewport(690, 740);
    const { user } = await openApp("/calendar");
    await cellOf(26);
    expect(document.querySelector("[data-slot=column-side]")).toBeNull();
    await user.click(await cellOf(26));
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${month}-26`));
  });

  test("app.calendar.02: from 840px it chooses the day for the column beside the calendar, and the calendar tab stays", async () => {
    device.viewport(900, 740);
    const { user } = await openApp("/calendar");
    // today is chosen at first: its day is in the column
    expect(
      await screen.findByRole("region", { name: new RegExp(`${partsOf(today).day}일`) }),
    ).toBeTruthy();
    await user.click(await cellOf(26));
    await waitFor(() => expect(window.location.pathname).toBe("/calendar"));
    expect(window.location.search).toContain(`d=${month}-26`);
    const chosen = await cellOf(26);
    expect(chosen.getAttribute("aria-current")).toBe("date");
    expect(chosen.getAttribute("aria-label")).toContain(m.calendar_cell_selected());
    expect(await screen.findByRole("region", { name: new RegExp("26일") })).toBeTruthy();
  });
});

describe("app.calendar.03: the calendar is the month and nothing around it", () => {
  test("app.calendar.03: no switch of month and week, no achievement line, no 이 달의 한 장; the head holds the month's name and its step", async () => {
    device.viewport(390, 844);
    await openApp("/calendar");
    await cellOf(1);
    expect(screen.queryByText(m.growth_month_page_open())).toBeNull();
    expect(screen.queryByText(/계획한 일/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^주$/ })).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  test("app.calendar.03: the name of the month opens the sheet of months, and a month in it turns the calendar", async () => {
    device.viewport(390, 844);
    const { user } = await openApp("/calendar");
    await cellOf(1);
    await user.click(
      screen.getByRole("heading", { level: 1 }).querySelector("button") as HTMLElement,
    );
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText(m.calendar_pick_title())).toBeTruthy();
    await user.click(
      within(sheet).getByRole("button", { name: m.calendar_pick_month_option({ month: 3 }) }),
    );
    await waitFor(() => expect(window.location.search).toContain(`${partsOf(today).year}-03`));
    await settle(100);
  });
});

describe("app.calendar.05: a month that cannot be read", () => {
  test("app.calendar.05: it is not drawn as an empty month: the reason and 다시 불러오기 take the grid's place, and the head can still turn the month", async () => {
    device.viewport(390, 844);
    serverFailsReadsOf('"endOn"');
    await openApp("/calendar");
    // the months are one scroll and each month that is drawn says it could not be read (how many are drawn is the window's size and when it was measured): the first of them is what is looked at
    // a read the server refuses is asked once more a second later (the one retry of the app's reads, TanStack's first delay of 1000ms) and only then is the month said not to be read: 975 to 1013ms after the launch returned, over findBy's second
    expect(
      (await screen.findAllByText(m.calendar_load_title(), {}, { timeout: 8000 })).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: m.common_retry() }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: m.common_next_month() })).toBeTruthy();
  });

  test("app.calendar.05: a month whose day records (the moods, the photos) cannot be read is not waited for: the reason and 다시 불러오기 take its grid's place, and the grid is not left busy", async () => {
    device.viewport(390, 844);
    // the records and the photos of a month are asked by their day; the plans by `endOn`, and they are answered
    const refused = serverFailsReadsOf('"day":{"$gte"');
    await openApp("/calendar");
    expect(
      (await screen.findAllByText(m.calendar_load_title(), {}, { timeout: 8000 })).length,
    ).toBeGreaterThan(0);
    expect(refused.failed()).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: m.common_retry() }).length).toBeGreaterThan(0);
    // this month's grid is not left waiting: once its own read is refused again (the app's one retry, a second later) the reason stands in its place
    const grid = m.calendar_grid_label({
      year: Number(month.slice(0, 4)),
      month: Number(month.slice(5)),
    });
    await waitFor(() => expect(screen.queryByRole("group", { name: grid })).toBeNull(), {
      timeout: 8000,
    });
  });
});

describe("app.calendar.06: the way back from a day", () => {
  test("app.calendar.06: back from a day opened on the calendar is the same month of the calendar", async () => {
    device.viewport(390, 844);
    const last = shiftMonth(month, -1);
    const { user } = await openApp(`/calendar?m=${last}`);
    await user.click(
      await screen.findByRole("button", {
        name: new RegExp(`^${partsOf(`${last}-01`).month}월 20일`),
      }),
    );
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${last}-20`));
    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe("/calendar"));
    expect(window.location.search).toContain(`m=${last}`);
  });
});

/** A tile's marks: none but the ones given. */
const marks = (given: Partial<TileMarks>): TileMarks => ({
  places: true,
  dots: false,
  trace: false,
  photo: false,
  faceLine: false,
  lanes: 0,
  ...given,
});

describe("app.calendar.09: the places a tile holds", () => {
  test("app.calendar.09: the places that fit a tile are two to a line with the last line giving its place to +N개, and an unmeasured tile holds all six", () => {
    expect(tileFit(0, marks({})).places).toBe(6);
    expect(tileFit(134, marks({ dots: true })).places).toBe(6);
    // 94px: the number and the routine dots leave two lines of places; with the pen arrow too, one
    expect(tileFit(94, marks({ dots: true })).places).toBe(4);
    expect(tileFit(94, marks({ dots: true, trace: true })).places).toBe(2);
    // 40px with two lanes has no room for a line of places: none is drawn, and the tile's name says them (app.calendar.37)
    expect(tileFit(40, marks({ dots: true, trace: true, lanes: 2 })).places).toBe(0);
    // 98px (690×740) with a photo: its mark keeps its line at the foot, so the dots and two lines of places do not fit; one
    expect(tileFit(98, marks({ dots: true, photo: true })).places).toBe(2);
    const slots = ["a", "b", "c"].map((key) => ({ kind: "open", key, category: "todo" }) as const);
    expect(layoutOf(slots, 2)).toEqual({ shown: [slots[0]], more: 2 });
    expect(layoutOf(slots).more).toBe(0);
  });
});

describe("app.calendar.35: the marks a small tile holds", () => {
  test("app.calendar.35: a 72px tile draws its number, one line of places and the marks that still fit, the dots before the pen arrow before the photo; a narrow one counts the face's line", () => {
    const all = { dots: true, trace: true, photo: true };
    // 72px: number 28, places 22, dots 14; no room is left for the arrow or the photo
    expect(tileFit(72, marks(all))).toEqual({
      places: 2,
      lines: 1,
      face: false,
      dots: true,
      trace: false,
      photo: false,
    });
    // the face under the number of a narrow tile takes the room of the dots
    expect(tileFit(72, marks({ ...all, faceLine: true }))).toEqual({
      places: 2,
      lines: 1,
      face: true,
      dots: false,
      trace: false,
      photo: false,
    });
    // a photo with no dots and no arrow keeps its line at the foot
    expect(tileFit(72, marks({ photo: true }))).toEqual({
      places: 2,
      lines: 1,
      face: false,
      dots: false,
      trace: false,
      photo: true,
    });
    // a tile of the calendar tab holds them all, and two lines of places
    expect(tileFit(134, marks(all))).toEqual({
      places: 4,
      lines: 2,
      face: false,
      dots: true,
      trace: true,
      photo: true,
    });
  });
});

describe("app.calendar.37: a narrow tile in a week with a band", () => {
  test("app.calendar.37: whatever a 72px tile holds, nothing it draws runs past its foot", () => {
    // QA 2026.12.02-7 P3-3: a circle ran past the foot of a narrow tile with a face and a band; the lines a tile draws add up to its height at most
    for (const lanes of [0, 1, 2])
      for (const faceLine of [false, true])
        for (const dots of [false, true]) {
          const fit = tileFit(72, marks({ dots, faceLine, lanes, trace: true, photo: true }));
          const used =
            28 +
            lanes * 8 +
            fit.lines * 22 +
            (fit.face ? 20 : 0) +
            (fit.dots ? 14 : 0) +
            (fit.trace ? 24 : 0) +
            (fit.photo ? 22 : 0);
          expect(used).toBeLessThanOrEqual(72);
        }
    // a tile with no place draws no place and no `+N개`: the tile's name says the plans
    const slots = [
      { kind: "open", key: "a", category: "appointment" },
      { kind: "done", key: "b", category: "appointment" },
    ] as const;
    expect(layoutOf(slots, 0)).toEqual({ shown: [], more: 0 });
  });
});

describe("app.calendar.04: 다가오는 날", () => {
  const entry = (key: string, title: string, on: string, category: string, state = "open") =>
    ({ key, title, on, category, state }) as never;

  test("app.calendar.04: the events, important plans and red days of the next 30 days, by date, three at most, with D-n", () => {
    const rows = upcomingOf(
      today,
      [
        entry("a", "생일", addDays(today, 17), "anniversary"),
        entry("b", "할 일", addDays(today, 2), "todo"),
        entry("c", "회의", addDays(today, 1), "important"),
        entry("d", "너무 먼 일", addDays(today, 31), "anniversary"),
        entry("e", "끝낸 기념일", addDays(today, 3), "anniversary", "done"),
        entry("f", "지난 일", addDays(today, -1), "anniversary"),
      ],
      new Map([[addDays(today, 5), "공휴일"]]),
    );
    expect(rows.map((row) => [row.title, row.away])).toEqual([
      ["회의", 1],
      ["공휴일", 5],
      ["생일", 17],
    ]);
    // the list is whole (the calendar shows its first three; the 할 일 tab all of it)
    expect(
      upcomingOf(
        today,
        [entry("g", "넷째", addDays(today, 20), "anniversary")],
        new Map([
          [addDays(today, 1), "a"],
          [addDays(today, 2), "b"],
          [addDays(today, 3), "c"],
        ]),
      ),
    ).toHaveLength(4);
  });
});

describe("app.calendar.08: with nothing coming there is no list", () => {
  test("app.calendar.08: with none there is none: no list, not even its name", () => {
    expect(upcomingOf(today, [], new Map())).toEqual([]);
  });
});
