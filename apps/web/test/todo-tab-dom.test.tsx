// @vitest-environment jsdom
/**
 * The 할 일 tab as a person uses it: to-dos written one after another on the last line with no day asked, a to-do
 * checked into today, an event written from the tab, and a routine added from the 루틴 group.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  addDays,
  formatShortWeekday,
  monthOf,
  todayOf,
  weekdayShortLabel,
} from "~/shared/lib/dates.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  settle,
  goTo,
  serverIs,
  theDay,
  untilSettled,
  type Opened,
  deviceIsFull,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const today = todayOf();

/** `12월 16일`: how a day of the calendar begins its name. */
const dayWords = (date: string): string =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

describe("the 언젠가 group", () => {
  test("app.todo.01: three titles and three Enters make three lines at the end, and no screen asks for a day", async () => {
    const { user } = await openApp("/someday");
    const line = await screen.findByRole("textbox", { name: m.someday_add() });
    await user.type(line, "하나{Enter}둘{Enter}셋{Enter}");
    await untilSettled();
    const titles = ["하나", "둘", "셋"];
    const rows = titles.map((title) => screen.getByText(title));
    for (const [at, row] of rows.entries()) {
      const next = rows[at + 1];
      if (next !== undefined)
        expect(row.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      (await screen.findByRole("textbox", { name: m.someday_add() })) as HTMLInputElement,
    ).toHaveProperty("value", "");
  });

  test("app.todo.02: an empty title and Enter does nothing", async () => {
    const { user } = await openApp("/someday");
    const before = mockState().items.length;
    const line = await screen.findByRole("textbox", { name: m.someday_add() });
    await user.type(line, "   {Enter}");
    await untilSettled();
    expect(mockState().items).toHaveLength(before);
  });

  test("app.todo.03: the circle does it in place: the line stays as a done line, and the circle takes it back", async () => {
    const { user } = await openApp("/someday");
    const title = "새 운동화 알아보기";
    await user.click(await screen.findByRole("button", { name: m.day_row_open({ title }) }));
    await untilSettled();
    // the line is where it was, done, and has no 날짜에 놓기 and no page to open
    const done = await screen.findByRole("button", { name: m.day_row_done({ title }) });
    expect(screen.getByText(title)).toBeDefined();
    expect(screen.queryByRole("button", { name: m.someday_place({ title }) })).toBeNull();
    expect(screen.queryByRole("button", { name: m.someday_detail({ title }) })).toBeNull();
    // the server wrote it done where it is: no day, nothing on today (D69, contract 11)
    const written = mockState().items.filter((each) => each.title === title);
    expect(written).toHaveLength(1);
    expect(written[0]?.outcome).toBe("done");
    expect(written[0]?.placement).toEqual({ kind: "someday" });
    expect(written[0]?.doneOn).toBeUndefined();
    await user.click(done);
    await untilSettled();
    expect(await screen.findByRole("button", { name: m.day_row_open({ title }) })).toBeDefined();
    expect(
      mockState().items.some((each) => each.title === title && each.placement.kind === "someday"),
    ).toBe(true);
  });
});

describe("the toast of a done to-do", () => {
  test("app.todo.25: it says 해냈어요 with 되돌리기, no word of today, and 되돌리기 gives the line back", async () => {
    const { user } = await openApp("/someday");
    const title = "새 운동화 알아보기";
    await user.click(await screen.findByRole("button", { name: m.day_row_open({ title }) }));
    expect(await screen.findByText(m.someday_checked_toast())).toBeDefined();
    expect(document.body.textContent).not.toContain("오늘 한 일");
    await user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await untilSettled();
    expect(await screen.findByRole("button", { name: m.day_row_open({ title }) })).toBeDefined();
  });
});

describe("이벤트 적기", () => {
  /** The page's own calendar (the list's column holds the calendar too): the day is pressed in the page; the months are one scroll, so the days of the next month are there to press. */
  const pageOf = (): HTMLElement => document.querySelector("[data-form-scope]") as HTMLElement;
  const dayButton = (date: string): Promise<HTMLElement> =>
    within(pageOf()).findByRole("button", {
      name: new RegExp(`^(${m.calendar_cell_today()}, )?${dayWords(date)}`),
    });
  const title = async (user: Opened["user"], text: string): Promise<void> => {
    await user.type(await screen.findByRole("textbox", { name: m.someday_title_label() }), text);
  };
  const make = async (user: Opened["user"]): Promise<void> => {
    await user.click(await screen.findByRole("button", { name: m.someday_write_make() }));
    await untilSettled();
  };
  const disabled = (element: HTMLElement): boolean =>
    (element as HTMLButtonElement).disabled ||
    element.getAttribute("aria-disabled") === "true" ||
    element.hasAttribute("data-disabled");

  test("app.todo.05: a day pressed 17 days ahead and 적기 make the event, and its card says D-17", async () => {
    const { user } = await openApp("/someday/write/event");
    await title(user, "제주 여행");
    const target = addDays(today, 17);
    await user.click(await dayButton(target));
    await make(user);
    const card = await screen.findByRole("button", {
      name: m.someday_event_open({ title: "제주 여행" }),
    });
    expect(within(card).getByText(m.someday_event_dday({ days: 17 }))).toBeDefined();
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
      document.querySelector("[data-form-scope] p[role=status]") as HTMLElement;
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
    /* a day that has passed, in the months the calendar draws around today: the past is pressed too (no `min`) */
    const past = addDays(today, -30);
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

  test("app.todo.24: a title typed on the 이벤트 group's last line opens 이벤트 적기 with it", async () => {
    const { user } = await openApp("/someday");
    await user.type(
      await screen.findByRole("textbox", { name: m.someday_event_line() }),
      "새 이벤트{Enter}",
    );
    const field = await screen.findByRole("textbox", { name: m.someday_title_label() });
    expect((field as HTMLInputElement).value).toBe("새 이벤트");
  });
});

describe("the 루틴 group", () => {
  test("app.todo.07: a routine added from the group stands in it, and a press opens its settings", async () => {
    const { user } = await openApp("/someday");
    await user.click(await screen.findByRole("button", { name: m.routine_add() }));
    await user.type(await screen.findByRole("textbox", { name: m.routine_name_label() }), "산책");
    await user.click(await screen.findByRole("button", { name: weekdayShortLabel(1) }));
    await user.click(screen.getByRole("button", { name: m.common_add() }));
    await untilSettled();
    const row = await screen.findByRole("button", {
      name: m.routine_open_routine({ name: "산책" }),
    });
    await user.click(row);
    await waitFor(async () =>
      expect(
        ((await screen.findByRole("textbox", { name: m.routine_name_label() })) as HTMLInputElement)
          .value,
      ).toBe("산책"),
    );
  });
});

describe("a to-do's page", () => {
  test("app.todo.09: a note saved on the page is the first line under the title in the list", async () => {
    const title = "옷장 정리";
    const waiting = mockState().items.find(
      (each) => each.title === title && each.placement.kind === "someday",
    );
    if (waiting === undefined) throw new Error("the to-do the test opens is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    await user.type(
      await screen.findByRole("textbox", { name: m.day_memo_label() }),
      "겨울 옷부터{Enter}정리함 사기",
    );
    await user.click(await screen.findByRole("button", { name: m.common_save() }));
    await untilSettled();
    expect(await screen.findByText(/겨울 옷부터/)).toBeDefined();
  });

  test("app.todo.10: the address of a to-do that is gone says so in one line, and the way back is the list", async () => {
    const { user } = await openApp("/someday/itm_gone");
    expect(await screen.findByText(m.someday_gone())).toBeDefined();
    await user.click(screen.getByRole("button", { name: m.someday_gone_back() }));
    expect(await screen.findByRole("textbox", { name: m.someday_add() })).toBeDefined();
    expect(screen.queryByText(m.someday_gone())).toBeNull();
  });
});

describe("the 할 일 tab in a window of two columns", () => {
  test("app.todo.11: at 802px the list stays and a routine's form stands beside it, with the tabs under", async () => {
    device.viewport(802, 1000);
    await openApp("/someday/routines/new");
    expect(await screen.findByRole("complementary", { name: m.routine_add() })).toBeDefined();
    expect(screen.getByRole("heading", { name: m.someday_events_title() })).toBeDefined();
    expect(screen.getByRole("navigation", { name: m.common_tab_bar() })).toBeDefined();
  });

  test("app.todo.12: a title being typed is still there when the window is folded and unfolded", async () => {
    device.viewport(802, 1000);
    const { user } = await openApp("/someday");
    await user.type(await screen.findByRole("textbox", { name: m.someday_add() }), "적던 줄");
    device.viewport(412, 915);
    await settle(100);
    device.viewport(802, 1000);
    await settle(100);
    expect(
      ((await screen.findByRole("textbox", { name: m.someday_add() })) as HTMLInputElement).value,
    ).toBe("적던 줄");
  });
});

describe("the 할 일 tab's two columns", () => {
  const columnOf = (name: string): string | null =>
    screen
      .getByRole("heading", { name })
      .closest("[data-slot^=column-]")
      ?.getAttribute("data-slot") ?? null;

  test("app.todo.14: from 840px the list is the left column and the place of a to-do the right one, with the 루틴 group in the list; from 600 to 839px the tab is one column, and a page that opens is the whole screen", async () => {
    device.viewport(900, 1000);
    const { user } = await openApp("/someday");
    await screen.findByRole("heading", { name: m.routine_section() });
    expect(columnOf(m.someday_events_title())).toBe("column-main");
    expect(columnOf(m.routine_section())).toBe("column-main");
    expect(document.querySelector("[data-slot=column-side] [data-slot=place-pane]")).not.toBeNull();
    await user.click(await screen.findByRole("button", { name: m.routine_add() }));
    expect(await screen.findByRole("complementary", { name: m.routine_add() })).toBeDefined();
    expect(document.querySelector("[data-slot=place-pane]")).toBeNull();
    // 690px: one column (D59): the side column is not drawn beside the list, a page that opens is the whole screen
    device.viewport(690, 1000);
    await openApp("/someday");
    await screen.findByRole("heading", { name: m.routine_section() });
    const side = document.querySelector("[data-slot=column-side]");
    expect(side === null || /(^|\s)hidden(\s|$)/.test(side.className)).toBe(true);
    await user.click(await screen.findByRole("button", { name: m.routine_add() }));
    const page = await screen
      .findByRole("complementary", { name: m.routine_add() })
      .catch(() => undefined);
    const main = document.querySelector("[data-slot=column-main]");
    expect(main?.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(page === undefined || page.isConnected).toBe(true);
  });

  test("app.todo.15: the line that writes a to-do and the pill of a to-do draw one mark each: the field has no ring of its own and the pill is the card's face", async () => {
    await openApp("/someday");
    const field = await screen.findByRole("textbox", { name: m.someday_add() });
    expect(field.className).toContain("focus-visible:ring-0");
    expect(field.className).toContain("border-0");
    const pill = (
      await screen.findAllByRole("button", { name: new RegExp(m.someday_promote()) })
    )[0];
    expect(pill?.className).toContain("bg-card");
    expect(pill?.className).not.toContain("text-primary-text");
  });
});

describe("the form of a routine", () => {
  const stretching = () => {
    const routine = mockState().routine.routines.find((each) => each.name === "스트레칭");
    if (routine === undefined) throw new Error("the routine the test changes is not in the seed");
    return routine;
  };

  test("app.todo.16: a routine's 저장 is in the foot from the first look, not enabled until something is changed, and 쉬기 and 보관 do not move when it is", async () => {
    const { user } = await openApp(`/routines/${stretching().id}`);
    const field = await screen.findByRole("textbox", { name: m.routine_name_label() });
    const rest = screen.getByRole("button", { name: m.routine_rest() });
    const save = screen.getByRole("button", { name: m.common_save() }) as HTMLButtonElement;
    expect(save.getAttribute("aria-disabled") === "true" || save.disabled).toBe(true);
    expect(document.querySelector("[data-slot=save-slot]")).toBeNull();
    const before = rest.compareDocumentPosition(save);
    await user.type(field, "x");
    const after = screen.getByRole("button", { name: m.common_save() }) as HTMLButtonElement;
    expect(after).toBe(save);
    expect(after.getAttribute("aria-disabled") === "true" || after.disabled).toBe(false);
    expect(screen.getByRole("button", { name: m.routine_rest() })).toBe(rest);
    expect(rest.compareDocumentPosition(after)).toBe(before);
    expect(document.querySelector("[data-slot=save-slot]")).toBeNull();
  });

  test("app.todo.17: the name's letters are counted as they are typed, and a ninth says so in its place at once", async () => {
    const { user } = await openApp("/routines/new");
    const field = await screen.findByRole("textbox", { name: m.routine_name_label() });
    expect(screen.getByText(m.routine_name_count({ count: 0, max: 8 }))).toBeDefined();
    await user.type(field, "12345678");
    expect(screen.getByText(m.routine_name_count({ count: 8, max: 8 }))).toBeDefined();
    expect(screen.queryByText(m.routine_name_too_long({ max: 8 }))).toBeNull();
    await user.type(field, "9");
    expect(screen.getByText(m.routine_name_count({ count: 9, max: 8 }))).toBeDefined();
    expect(await screen.findByText(m.routine_name_too_long({ max: 8 }))).toBeDefined();
    await user.click(await screen.findByRole("button", { name: weekdayShortLabel(1) }));
    const add = screen.getByRole("button", { name: m.common_add() }) as HTMLButtonElement;
    expect(add.getAttribute("aria-disabled") === "true" || add.disabled).toBe(true);
  });
});

describe("the line to write on, at the end of every list that can take one", () => {
  test("app.todo.31: a name typed on the emotions' last line opens the form that adds one, with the name", async () => {
    const { user } = await openApp("/moods");
    await user.type(
      await screen.findByRole("textbox", { name: m.record_emotion_add() }),
      "새 감정{Enter}",
    );
    const name = await screen.findByRole("textbox", { name: m.record_name_label() });
    expect((name as HTMLInputElement).value).toBe("새 감정");
  });

  test("app.todo.32: a name typed on the access keys' last line opens the page that makes one, with the name; the list says nothing of there being none", async () => {
    const { user } = await openApp("/settings/tokens");
    await user.type(
      await screen.findByRole("textbox", { name: m.tokens_create() }),
      "노트북{Enter}",
    );
    const name = await screen.findByRole("textbox", { name: m.tokens_form_name() });
    expect((name as HTMLInputElement).value).toBe("노트북");
  });

  test("app.todo.33: a to-do typed on the unplaced to-dos' last line beside the day is written with no day", async () => {
    device.viewport(1280, 800);
    const { user } = await openApp(`/day/${today}`);
    const before = mockState().items.length;
    await user.type(
      await screen.findByRole("textbox", { name: m.plan_side_add() }),
      "곁단의 할 일{Enter}",
    );
    await untilSettled();
    const made = mockState().items.find((each) => each.title === "곁단의 할 일");
    expect(mockState().items.length).toBe(before + 1);
    expect(made?.placement).toEqual({ kind: "someday" });
  });

  test("app.todo.34: the preparing of an event is written on its page's last line, hanging on the event", async () => {
    const event = mockState().items.find((each) => each.category === "anniversary");
    if (event === undefined || event.placement.kind !== "date")
      throw new Error("the seed has no event on a day");
    const { user } = await openApp(`/day/${event.placement.on}/items/${event.id}`);
    await user.type(
      await screen.findByRole("textbox", { name: m.plan_todos_add_event() }),
      "표 사기{Enter}",
    );
    await untilSettled();
    const made = mockState().items.find((each) => each.title === "표 사기");
    expect(made?.parent).toBeDefined();
  });
});

describe("a to-do done where it is (D69)", () => {
  test("app.todo.35: it is not on today's day, in its plan or as an acorn, and it stays on the list", async () => {
    const { user } = await openApp("/someday");
    const title = "새 운동화 알아보기";
    await user.click(await screen.findByRole("button", { name: m.day_row_open({ title }) }));
    await untilSettled();
    await goTo(`/day/${today}`);
    const day = await theDay();
    expect(within(day).queryByText(title)).toBeNull();
    expect(within(day).queryByRole("img", { name: new RegExp(title) })).toBeNull();
    expect(
      mockState().items.some((each) => each.title === title && each.placement.kind === "date"),
    ).toBe(false);
  });

  test("app.todo.36: the to-dos done on earlier visits are folded at the end of the lines as 해낸 것 N개, and the circle of one takes it back", async () => {
    serverIs({
      seed: (state) => {
        state.items.push({
          id: "itm_01941f29-7c10-7b74-b38c-8e9d1294f400",
          title: "먼저 해낸 일",
          category: "todo",
          placement: { kind: "someday" },
          outcome: "done",
          chainRoot: "itm_01941f29-7c10-7b74-b38c-8e9d1294f400",
        });
      },
    });
    const { user } = await openApp("/someday");
    const fold = await screen.findByRole("button", { name: m.someday_done_fold({ count: 1 }) });
    expect(screen.queryByText("먼저 해낸 일")).toBeNull();
    await user.click(fold);
    await user.click(
      await screen.findByRole("button", { name: m.day_row_done({ title: "먼저 해낸 일" }) }),
    );
    await untilSettled();
    expect(
      await screen.findByRole("button", { name: m.day_row_open({ title: "먼저 해낸 일" }) }),
    ).toBeDefined();
  });
});
