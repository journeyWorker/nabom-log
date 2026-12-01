// @vitest-environment jsdom
/**
 * 이벤트 적기 as a person uses it: the title, the days pressed in the calendar and written over it, the repeat and the
 * time, 적기 in the bar at the foot, and the line after it with 되돌리기.
 */
import { describe, expect, test, vi } from "vite-plus/test";
import { Event } from "~/shared/telemetry/events.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatShortWeekday, monthOf, todayOf } from "~/shared/lib/dates.ts";
import {
  deviceIsFull,
  isDisabled as disabled,
  mockState,
  openApp,
  screen,
  untilSettled,
  type Opened,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const today = todayOf();

/** `12월 16일`: how a day of the calendar begins its name. */
const dayWords = (date: string): string =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

/** The page's own calendar (the list's column holds the calendar too): the day is pressed in the page; the months are one scroll, so the days of the next month are there to press. */
const pageOf = (): HTMLElement => document.querySelector("[data-form-scope]") as HTMLElement;
const dayButton = async (date: string): Promise<HTMLElement> => {
  // the form is there when the device has read the draft of it (a wait stands in its place until then), not when the screen is
  await screen.findByRole("textbox", { name: m.someday_title_label() });
  return within(pageOf()).findByRole("button", {
    name: new RegExp(`^(${m.calendar_cell_today()}, )?${dayWords(date)}`),
  });
};
const title = async (user: Opened["user"], text: string): Promise<void> => {
  await user.type(await screen.findByRole("textbox", { name: m.someday_title_label() }), text);
};
const make = async (user: Opened["user"]): Promise<void> => {
  await user.click(await screen.findByRole("button", { name: m.someday_write_make() }));
  await untilSettled();
};

describe("이벤트 적기", () => {
  test("app.todo.05: a day pressed 17 days ahead and 적기 make the event, and its card says D-17", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "제주 여행");
    const target = addDays(today, 17);
    await user.click(await dayButton(target));
    await make(user);
    // the group shows the nearest three; the event 17 days away is in the sheet of all of them
    await user.click(await screen.findByRole("button", { name: m.someday_events_all() }));
    const row = within(await screen.findByRole("dialog")).getByRole("button", {
      /* the row itself, not its 위로 and 아래로 */
      name: (name) =>
        name.startsWith("제주 여행") &&
        name !== m.common_order_up({ name: "제주 여행" }) &&
        name !== m.common_order_down({ name: "제주 여행" }),
    });
    expect(within(row).getByText(m.calendar_upcoming_away({ count: 17 }))).toBeDefined();
    const made = mockState().items.find((each) => each.title === "제주 여행");
    expect(made?.category).toBe("anniversary");
    expect(made?.when).toBeUndefined();
  });

  test("app.todo.06: 적기 does not press with no title or with no day", async () => {
    const { user } = await openApp("/someday/write/event");
    const add = await screen.findByRole("button", { name: m.someday_write_make() });
    expect(disabled(add)).toBe(true);
    // what is missing is said in a line whose place is there all the time: first the title, then the day, then nothing
    const reason = (): HTMLElement =>
      add.parentElement?.querySelector("p[role=status]") as HTMLElement;
    const place = reason();
    expect(place.textContent).toBe(m.errors_title_required());
    await title(user, "제목");
    expect(reason()).toBe(place);
    expect(place.textContent).toBe(m.someday_write_pick_day());
    expect(disabled(add)).toBe(true);
    await user.click(await dayButton(today));
    expect(reason()).toBe(place);
    expect(place.textContent).toBe("");
    expect(disabled(add)).toBe(false);
  });

  test("app.todo.26: a title with no day and a day with no title do not press 적기", async () => {
    const { user } = await openApp("/someday/write/event");
    const add = await screen.findByRole("button", { name: m.someday_write_make() });
    await title(user, "제목만");
    expect(disabled(add)).toBe(true);
    await user.clear(await screen.findByRole("textbox", { name: m.someday_title_label() }));
    await user.click(await dayButton(today));
    expect(disabled(add)).toBe(true);
  });

  test("app.todo.20: two days pressed are the first and the last day of one event over several days", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "여름 휴가");
    const first = addDays(today, 3);
    const last = addDays(first, 2);
    await user.click(await dayButton(first));
    await user.click(await dayButton(last));
    await make(user);
    const made = mockState().items.find((each) => each.title === "여름 휴가");
    expect(made?.placement).toEqual({ kind: "date", on: first });
    expect(made?.when).toEqual({ kind: "span", to: last });
  });

  test("app.todo.21: with several days chosen the repeat and the time do not press", async () => {
    const { user } = await openApp("/someday/write/event");
    const first = addDays(today, 3);
    const last = addDays(first, 2);
    await user.click(await dayButton(first));
    const repeat = await screen.findByRole("radio", { name: m.someday_repeat_yearly() });
    expect(disabled(repeat)).toBe(false);
    await user.click(await dayButton(last));
    expect(disabled(await screen.findByRole("radio", { name: m.someday_repeat_yearly() }))).toBe(
      true,
    );
    expect(
      disabled(
        await screen.findByRole("button", { name: new RegExp(`^${m.someday_write_time()}`) }),
      ),
    ).toBe(true);
  });

  test("app.todo.22: every year from a day that has passed is a repeat that begins on that day", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "똥구리 생일");
    /* a day that has passed, in the week above today's (the calendar opens with today's week at its top and draws the weeks around it): the past is pressed too (no `min`) */
    const past = addDays(today, -7);
    await user.click(await dayButton(past));
    await user.click(await screen.findByRole("radio", { name: m.someday_repeat_yearly() }));
    await make(user);
    const series = mockState().series.find((each) => each.title === "똥구리 생일");
    expect(series?.start).toBe(past);
    expect(series?.rrule).toContain("FREQ=YEARLY");
    expect(series?.category).toBe("anniversary");
  });

  test("app.todo.23: a time chosen is the time of the one day, and none is all day", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "저녁 모임");
    await user.click(await dayButton(today));
    await user.click(
      await screen.findByRole("button", {
        name: new RegExp(`^${m.someday_write_time()} ${m.someday_write_all_day()}`),
      }),
    );
    await user.click(await screen.findByRole("button", { name: m.time_done() }));
    await make(user);
    const made = mockState().items.find((each) => each.title === "저녁 모임");
    expect(made?.when).toMatchObject({ kind: "timed", start: "09:00" });
  });

  test("app.todo.27: a day before the first day is the new first day, not a stretch", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "앞의 날");
    const month = monthOf(today);
    await user.click(await dayButton(`${month}-20`));
    await user.click(await dayButton(`${month}-10`));
    await make(user);
    const made = mockState().items.find((each) => each.title === "앞의 날");
    expect(made?.placement).toEqual({ kind: "date", on: `${month}-10` });
    expect(made?.when).toBeUndefined();
  });

  test("app.todo.28: the time put back to all day takes the end with it", async () => {
    const { user } = await openApp("/someday/write/event");
    await user.click(await dayButton(today));
    const timeRow = () =>
      screen.findByRole("button", { name: new RegExp(`^${m.someday_write_time()} `) });
    await user.click(await timeRow());
    await user.click(await screen.findByRole("button", { name: m.time_done() }));
    await user.click(
      await screen.findByRole("button", { name: new RegExp(`^${m.someday_write_time_end()} `) }),
    );
    await user.click(await screen.findByRole("button", { name: m.time_done() }));
    await user.click(await timeRow());
    await user.click(await screen.findByRole("button", { name: m.someday_write_time_clear() }));
    expect(await timeRow()).toHaveProperty(
      "ariaLabel",
      `${m.someday_write_time()} ${m.someday_write_all_day()}`,
    );
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${m.someday_write_time_end()} `) }),
    ).toBeNull();
  });

  test("app.todo.29: 적기 makes the event, opens the 할 일 tab and says which day it was written on", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "돌아오기");
    await user.click(await dayButton(today));
    await make(user);
    expect(
      await screen.findByText(new RegExp(`${formatShortWeekday(today)}에 적었어요`)),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: m.someday_write_make() })).toBeNull();
    expect(await screen.findByRole("heading", { name: m.someday_events_title() })).toBeDefined();
  });

  test("app.todo.30: a device that cannot keep the write leaves what was typed and 적기 pressable again", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "못 적음");
    await user.click(await dayButton(today));
    deviceIsFull();
    await make(user);
    const field = (await screen.findByRole("textbox", {
      name: m.someday_title_label(),
    })) as HTMLInputElement;
    expect(field.value).toBe("못 적음");
    expect(disabled(await screen.findByRole("button", { name: m.someday_write_make() }))).toBe(
      false,
    );
  });

  test("app.todo.30: a device that cannot keep the write is told to PostHog, with the write and why", async () => {
    const { user } = await openApp("/someday/write/event");
    // the launch's own module: a closed app keeps nothing in memory, and the test reads the one that is open
    const { telemetry } = await import("~/shared/telemetry/index.ts");
    const heard = vi.spyOn(telemetry, "exception").mockImplementation(() => undefined);
    const tracked = vi.spyOn(telemetry, "track").mockImplementation(() => undefined);
    await title(user, "못 적음");
    await user.click(await dayButton(today));
    deviceIsFull();
    await make(user);
    await waitFor(() =>
      expect(tracked).toHaveBeenCalledWith(
        Event.DeviceWriteFailed,
        expect.objectContaining({ error_name: "QuotaExceededError" }),
      ),
    );
    expect(heard).toHaveBeenCalledWith(
      expect.objectContaining({ name: "QuotaExceededError" }),
      expect.objectContaining({ failure: "device-write" }),
    );
  });

  test("app.todo.24: a title typed on the 이벤트 group's last line opens 이벤트 적기 with it", async () => {
    const { user } = await openApp("/someday");
    await user.type(
      await screen.findByRole("textbox", { name: m.someday_event_line() }),
      "새 이벤트{Enter}",
    );
    const field = await screen.findByRole("textbox", { name: m.someday_title_label() });
    expect((field as HTMLInputElement).value).toBe("새 이벤트");
  });

  test("app.todo.40: the days chosen are written over the calendar, and with several days the note is under the faded repeat and time", async () => {
    const { user } = await openApp("/someday/write/event");
    const first = addDays(today, 3);
    const last = addDays(first, 2);
    const line = (): HTMLElement =>
      document.querySelector("[data-form-scope] p[aria-live=polite]") as HTMLElement;
    // the form is there when the device has read the draft of it (a wait stands in its place until then), not when the screen is
    await screen.findByRole("textbox", { name: m.someday_title_label() });
    const held = line();
    expect(held.textContent).toBe("");
    expect(screen.queryByText(m.someday_write_stretch_note())).toBeNull();
    await user.click(await dayButton(first));
    expect(line()).toBe(held);
    expect(held.textContent).toBe(formatShortWeekday(first));
    await user.click(await dayButton(last));
    expect(held.textContent).toBe(
      m.someday_write_days_span({
        from: formatShortWeekday(first),
        to: formatShortWeekday(last),
      }),
    );
    expect(await screen.findByText(m.someday_write_stretch_note())).toBeDefined();
    await user.click(await dayButton(first));
    await waitFor(() => expect(screen.queryByText(m.someday_write_stretch_note())).toBeNull());
  });

  test("app.todo.41: 적기 is in the bar at the foot, the form's own button, not in the flow of the form", async () => {
    await openApp("/someday/write/event");
    const add = (await screen.findByRole("button", {
      name: m.someday_write_make(),
    })) as HTMLButtonElement;
    const form = document.querySelector("form") as HTMLFormElement;
    expect(form.contains(add)).toBe(false);
    expect(add.form).toBe(form);
  });

  test("app.todo.42: the line after an event is written has 되돌리기, which takes the event back", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "돌아올 이벤트");
    await user.click(await dayButton(addDays(today, 4)));
    await make(user);
    await screen.findByText(new RegExp("에 적었어요"));
    expect(mockState().items.some((each) => each.title === "돌아올 이벤트")).toBe(true);
    await user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await untilSettled();
    expect(mockState().items.some((each) => each.title === "돌아올 이벤트")).toBe(false);
  });

  test("app.todo.42: and the line after a repeat is written takes the whole repeat back", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "해마다");
    await user.click(await dayButton(addDays(today, 4)));
    await user.click(await screen.findByRole("radio", { name: m.someday_repeat_yearly() }));
    await make(user);
    await screen.findByText(new RegExp("에 적었어요"));
    expect(mockState().series.some((each) => each.title === "해마다")).toBe(true);
    await user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await untilSettled();
    const left = mockState().series.find((each) => each.title === "해마다");
    // ended before it began: it makes no day
    expect(left?.until).toBeDefined();
    expect((left?.until ?? "9999") < (left?.start ?? "")).toBe(true);
  });
});
