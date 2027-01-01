// @vitest-environment jsdom
/**
 * The hour the day begins at (D65): chosen in the settings, it moves today (the hours before it are yesterday's), and the
 * day's axis runs from it to the next one. The clock is the device's, so each test sets it; the hour is set on the device
 * as the profile would have given it.
 */
import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { DEFAULT_DAY_START, setDayStart } from "~/shared/lib/day/index.ts";
import {
  deviceHolds,
  forgetSentRequests,
  goTo,
  mockState,
  openApp,
  requestsSent,
  screen,
  serverCannotTakeWrites,
  serverIs,
  serverTakesTime,
  theDayAsDrawn,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";
import { blocks, dayHolds, plan, slots, daysOpenAsTimetable } from "./support/day-world.ts";

vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });

useApp();
daysOpenAsTimetable();

beforeEach(() => setDayStart(DEFAULT_DAY_START));

/** The 10th of December 2026 (the 9th for the night before it) at the time in Seoul (UTC+9). */
const at = (hour: number, minute = 0, day = 10): void => {
  vi.setSystemTime(new Date(Date.UTC(2026, 11, day, hour - 9, minute)));
};

/** `오후 2시`: how the axis names an hour (an hour past 23 is the next morning's). */
const name = (hour: number): string =>
  `${hour % 24 >= 12 ? m.time_pm() : m.time_am()} ${hour % 12 === 0 ? 12 : hour % 12}시`;

const slotNames = (day: HTMLElement): ReadonlyArray<string | null> =>
  slots(day).map((slot) => slot.getAttribute("aria-label"));

/** The names of the 24 hours from `first`: what the axis of a day that begins at `first` shows. */
const hoursFrom = (first: number): ReadonlyArray<string> =>
  Array.from({ length: 24 }, (_, at) => m.day_slot({ hour: name(first + at) }));

const optionOf = (hour: number) => screen.findByRole("option", { name: name(hour) });

test("app.daystart.01: choosing 오전 5시 on the time column and 저장 moves the row of the settings and the first hour of the axis", async () => {
  at(12);
  serverIs({ empty: true });
  const { user } = await openApp("/settings/day-start");
  await user.click(await optionOf(5));
  await waitFor(async () => expect((await optionOf(5)).getAttribute("aria-selected")).toBe("true"));
  await user.click(screen.getByRole("button", { name: m.common_save() }));
  await waitFor(() => expect(mockState().weather.dayStart).toBe(5));
  // back at the settings, the row says so
  await screen.findByRole("heading", { name: m.settings_title() });
  expect(await screen.findByText(name(5))).toBeTruthy();
  await openApp("/day");
  const day = await theDayAsDrawn();
  expect(slotNames(day)[0]).toBe(m.day_slot({ hour: name(5) }));
});

test("app.daystart.02: an hour the server did not take puts the old one back, says so, and nothing is pressed while it is written", async () => {
  at(12);
  serverIs({ empty: true });
  const { user } = await openApp("/settings/day-start");
  expect((await optionOf(6)).getAttribute("aria-selected")).toBe("true");
  serverCannotTakeWrites();
  serverTakesTime(250);
  await user.click(await optionOf(5));
  const save = screen.getByRole("button", { name: m.common_save() });
  await user.click(save);
  // while the write is on its way the column takes nothing and 저장 waits
  await waitFor(() => expect(save.getAttribute("aria-busy")).toBe("true"));
  expect(
    screen.getByRole("listbox", { name: m.settings_day_start() }).closest("[inert]"),
  ).not.toBeNull();
  expect(await screen.findByRole("alert")).toBeTruthy();
  await waitFor(async () => expect((await optionOf(6)).getAttribute("aria-selected")).toBe("true"));
  expect(save.hasAttribute("aria-busy")).toBe(false);
});

test("app.daystart.03: at half past one in the morning the day that is open is yesterday's", async () => {
  at(1, 30);
  serverIs({ empty: true });
  await openApp("/day");
  expect(await theDayAsDrawn("2026-12-09")).toBeTruthy();
});

test("app.daystart.04: a routine checked at half past one in the morning is stuck on yesterday, not on the calendar's today", async () => {
  at(1, 30);
  serverIs({
    empty: true,
    seed: (state) => {
      state.routine.routines = [
        {
          id: "rtn_01930000-0000-7000-8000-000000000001",
          name: "스트레칭",
          color: "green",
          order: 1,
          createdOn: "2026-11-01",
          dayRules: [{ from: "2026-11-01", days: [0, 1, 2, 3, 4, 5, 6] }],
        },
      ] as never;
    },
  });
  const { user } = await openApp("/day");
  const day = await theDayAsDrawn("2026-12-09");
  await user.click(
    await within(day).findByRole("button", { name: m.routine_row_open({ name: "스트레칭" }) }),
  );
  await waitFor(() => expect(mockState().routine.stickers).toHaveLength(1));
  expect(mockState().routine.stickers[0]?.on).toBe("2026-12-09");
});

test("app.daystart.05: the axis names 24 hours from the hour the day begins at, and ends on the line and name of the next day's first", async () => {
  at(12);
  serverIs({ empty: true });
  await openApp("/day");
  const day = await theDayAsDrawn();
  expect(slotNames(day)).toEqual(hoursFrom(6));
  // midnight is in the middle of it, once
  expect(slotNames(day).filter((each) => each === m.day_slot({ hour: name(0) }))).toHaveLength(1);
  expect(day.querySelector("[data-slot=axis-end]")?.textContent).toBe(name(6));
});

test("app.daystart.06: a day that begins at 오전 11시 still has 24 names and none of them is hidden", async () => {
  at(12);
  setDayStart(11);
  serverIs({
    empty: true,
    seed: (state) => {
      state.weather.dayStart = 11;
    },
  });
  await openApp("/day");
  const day = await theDayAsDrawn();
  expect(slotNames(day)).toEqual(hoursFrom(11));
  expect(day.querySelector("[data-slot=time-axis] span.invisible")).toBeNull();
  expect(day.querySelector("[data-slot=axis-end]")?.textContent).toBe(name(11));
});

test("app.daystart.07: the axis is the only one on the day, and nothing of another day follows its last line", async () => {
  at(12);
  dayHolds("2026-12-11", [plan("2026-12-11", "다음 날 일정", { when: timed("09:00") })]);
  await openApp("/day");
  const day = await theDayAsDrawn();
  expect(day.querySelectorAll("[data-slot=time-axis]")).toHaveLength(1);
  const end = day.querySelector("[data-slot=axis-end]");
  const scroll = day.querySelector("[data-slot=day-scroll]");
  expect(scroll?.textContent).not.toContain("다음 날 일정");
  expect(scroll?.textContent).not.toContain("12월 11일");
  expect(end).not.toBeNull();
});

test("app.daystart.08: another day of the week begins at the same hour, and the plans of today do not run on into it", async () => {
  at(12);
  dayHolds("2026-12-10", [plan("2026-12-10", "오늘 일정", { when: timed("23:00", "23:30") })]);
  await openApp("/day/2026-12-11");
  const day = await theDayAsDrawn("2026-12-11");
  expect(slotNames(day)[0]).toBe(m.day_slot({ hour: name(6) }));
  expect(blocks(day)).toHaveLength(0);
});

test("app.daystart.11: at one in the morning the question of yesterday's evening is asked, and at five in the afternoon it is not", async () => {
  at(1);
  serverIs({ empty: true });
  await openApp("/day");
  await theDayAsDrawn("2026-12-09");
  expect(await screen.findByText(m.day_evening_ask())).toBeTruthy();
});

test("app.daystart.11: at five in the afternoon the evening question is not asked", async () => {
  at(17);
  serverIs({ empty: true });
  await openApp("/day");
  await theDayAsDrawn("2026-12-10");
  expect(screen.queryByText(m.day_evening_ask())).toBeNull();
});

test("app.daystart.12: yesterday's emotion that is already left keeps the question away in the small hours", async () => {
  at(1);
  serverIs({
    empty: true,
    seed: (state) => {
      const mood = DEFAULT_EMOTIONS[0]?.id;
      state.record.days.push({ day: "2026-12-09", ...(mood === undefined ? {} : { mood }) });
    },
  });
  await openApp("/day");
  const day = await theDayAsDrawn("2026-12-09");
  await waitFor(() => expect(within(day).getByRole("button", { name: /돌아보기$/ })).toBeTruthy());
  expect(screen.queryByText(m.day_evening_ask())).toBeNull();
});

test("app.daystart.13: a plan at four in the morning of a day that begins at six stands below the evening and is written on that day", async () => {
  at(12);
  dayHolds("2026-12-10", [plan("2026-12-10", "새벽 통화", { when: timed("04:00", "05:00") })]);
  const { user } = await openApp("/day");
  const day = await theDayAsDrawn();
  const [block] = blocks(day);
  expect(block?.textContent).toContain("새벽 통화");
  // 22 hours below the first line of 오전 6시: 22 × 56px, and the 2px of the seam
  expect(block?.style.top).toBe(`${22 * 56 + 2}px`);
  // a place pressed in the small hours begins a plan at one, on the same day
  const one = within(day).getByRole("button", { name: m.day_slot({ hour: name(25) }) });
  await user.click(one);
  const field = await within(day).findByRole("textbox", { name: m.day_new_block() });
  await user.type(field, "야식{Enter}");
  await waitFor(() => expect(mockState().items.some((item) => item.title === "야식")).toBe(true));
  const kept = mockState().items.find((item) => item.title === "야식");
  expect(kept?.placement).toEqual({ kind: "date", on: "2026-12-10" });
  expect(kept?.when).toMatchObject({ kind: "timed", start: "01:00" });
});

test("saving the hour reads again what is on the screen and leaves no error for the reads no screen shows, which are read again when their screen opens", async () => {
  at(5, 30);
  dayHolds("2026-12-09", [plan("2026-12-09", "아침 산책")]);
  await openApp("/day");
  await theDayAsDrawn("2026-12-09");
  await waitUntilSaved("아침 산책");
  expect(await deviceHolds('["days.get","2026-12-09"]')).toBe(true);
  // opened again in the settings: the device brings the day's reads back, and no screen has asked for them
  const { user } = await openApp("/settings/day-start");
  // what `main.tsx` adds: the reads that fail are told. Dynamic on purpose, as `openApp`'s are: this launch's own modules
  const { startTelemetry } = await import("~/app/telemetry.ts");
  const { queryClient } = await import("~/app/query-client.ts");
  const { router } = await import("~/app/router.tsx");
  const { Event, telemetry } = await import("~/shared/telemetry/index.ts");
  const exception = vi.spyOn(telemetry, "exception").mockImplementation(() => undefined);
  const track = vi.spyOn(telemetry, "track").mockImplementation(() => undefined);
  startTelemetry(router, queryClient);
  // written elsewhere since the device's copy was made: only a read made again shows it
  mockState().items.push(plan("2026-12-09", "새벽에 더한 일정") as never);
  await user.click(await optionOf(5));
  await waitFor(async () => expect((await optionOf(5)).getAttribute("aria-selected")).toBe("true"));
  forgetSentRequests();
  await user.click(screen.getByRole("button", { name: m.common_save() }));
  await screen.findByRole("heading", { name: m.settings_title() });
  expect(requestsSent()).toContain("GET /v1/profiles/me");
  expect(exception).not.toHaveBeenCalled();
  expect(track).not.toHaveBeenCalledWith(Event.ReadRefreshFailed, expect.anything());
  // at half past five a day that begins at five is the 10th: no screen shows the 9th, and nothing of it is asked yet
  expect(requestsSent()).not.toContain("GET /v1/days/2026-12-09");
  await goTo("/day/2026-12-09");
  const day = await theDayAsDrawn("2026-12-09");
  expect(await within(day).findByText("새벽에 더한 일정")).toBeTruthy();
  expect(requestsSent()).toContain("GET /v1/days/2026-12-09");
});

/** The time of a plan on the axis: an hour long when no end is given. */
function timed(start: string, end?: string) {
  return { kind: "timed", start, ...(end === undefined ? {} : { end }) } as const;
}
