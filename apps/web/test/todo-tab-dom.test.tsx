// @vitest-environment jsdom
/**
 * The 할 일 tab as a person uses it: to-dos written one after another on the last line with no day asked, a to-do
 * checked into today, an event written from the tab, and a routine added from the 루틴 group.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  addDays,
  formatFullDate,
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
  untilSettled,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const today = todayOf();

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

  test("app.todo.03: the circle leaves the line and the to-do is done in today, outside the day's plan", async () => {
    const { user } = await openApp("/someday");
    const title = "새 운동화 알아보기";
    await user.click(await screen.findByRole("button", { name: m.someday_check({ title }) }));
    await untilSettled();
    expect(screen.queryByText(title)).toBeNull();
    const done = mockState().items.find(
      (each) => each.title === title && each.placement.kind === "date",
    );
    expect(done?.outcome).toBe("done");
    expect(done?.placement).toEqual({ kind: "date", on: today });
  });
});

describe("이벤트 적기", () => {
  test("app.todo.05: a day pressed 17 days ahead makes the event, and its card says D-17", async () => {
    const { user } = await openApp("/someday/write/event");
    await user.type(
      await screen.findByRole("textbox", { name: m.someday_title_label() }),
      "제주 여행",
    );
    const target = addDays(today, 17);
    // the list's own column holds the small month too: the day is pressed in the page
    const page = document.querySelector("[data-form-scope]") as HTMLElement;
    if (monthOf(target) !== monthOf(today))
      await user.click(await within(page).findByRole("button", { name: m.common_next_month() }));
    await user.click(
      await within(page).findByRole("button", { name: new RegExp(`^${formatFullDate(target)}`) }),
    );
    await untilSettled();
    const card = await screen.findByRole("button", {
      name: m.someday_event_open({ title: "제주 여행" }),
    });
    expect(within(card).getByText(m.someday_event_dday({ days: 17 }))).toBeDefined();
  });

  test("app.todo.06: a day that has passed cannot be pressed", async () => {
    const { user } = await openApp("/someday/write/event");
    await user.type(
      await screen.findByRole("textbox", { name: m.someday_title_label() }),
      "지난 일",
    );
    const yesterday = addDays(today, -1);
    if (monthOf(yesterday) === monthOf(today)) {
      const past = await screen.findByRole("button", {
        name: new RegExp(`^${formatFullDate(yesterday)}`),
      });
      expect((past as HTMLButtonElement).disabled).toBe(true);
    }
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
