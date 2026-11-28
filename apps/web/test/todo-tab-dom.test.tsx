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
    if (monthOf(target) !== monthOf(today))
      await user.click(await screen.findByRole("button", { name: m.common_next_month() }));
    await user.click(
      await screen.findByRole("button", { name: new RegExp(`^${formatFullDate(target)}`) }),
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
