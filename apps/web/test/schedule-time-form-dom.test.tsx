// @vitest-environment jsdom
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatFullDate, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  deviceStopsAnswering,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  untilSettled,
  useApp,
  waitFor,
  waitingWrites,
  within,
  type Opened,
  theDay,
} from "./support/dom.tsx";
import { deviceOf } from "./support/device-store.ts";

/** How a day of the calendar begins its name: `12월 5일`, then what is written on it. */
const dayName = (date: string): RegExp =>
  new RegExp(`^${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일(,|$)`);

useApp();

const today = todayOf();
/** Days of next month: a date that is not past, and in one month whatever day the test runs on. */
const later = (day: number): string =>
  `${shiftMonth(monthOf(today), 1)}-${String(day).padStart(2, "0")}`;

const planOf = (title: string, on: string, extra: Partial<PlanItemState> = {}): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title,
    category: "todo",
    placement: { kind: "date", on },
    outcome: "open",
    chainRoot: id,
    chainRootOn: on,
    ...extra,
  } as PlanItemState;
};

const holding = (...items: ReadonlyArray<PlanItemState>) =>
  serverIs({ seed: (state) => state.items.push(...items) });

const pageOf = (item: PlanItemState): string =>
  `/day/${item.placement.kind === "date" ? item.placement.on : ""}/items/${item.id}`;

/** The page of a plan that was made on the day with its title alone (all day, no note), as the axis and the line make one (D47). */
const openPlan = (title: string, on: string = today) => {
  const plan = planOf(title, on);
  holding(plan);
  return openApp(pageOf(plan));
};

const SAVE = () =>
  screen.findByRole("button", { name: m.common_save() }) as Promise<HTMLButtonElement>;
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

/** A row of the page that opens a sheet (`시작 오전 9:00`): found by its name's first word and what it says now. */
const rowOf = (label: string, value: RegExp | string) =>
  screen.findByRole("button", {
    name: new RegExp(`^${label} ${typeof value === "string" ? value : value.source}`),
  });

/** A column of the open time sheet: 오전·오후, 시 or 분. */
const column = (name: string): HTMLElement => screen.getByRole("listbox", { name });
/** What a column has chosen: the line it reads as selected, which is also the line a reader is on. */
const chosenIn = (name: string): string | null => {
  const list = column(name);
  const chosen = within(list).getByRole("option", { selected: true });
  expect(list.getAttribute("aria-activedescendant")).toBe(chosen.id);
  return chosen.textContent;
};

/** Chooses a time on the open sheet as its columns say it (오전·오후, the hour 1 to 12, the minute), then 완료. */
const chooseTime = async (
  user: Opened["user"],
  half: "am" | "pm",
  hour: string,
  minute: string,
): Promise<void> => {
  await screen.findByRole("listbox", { name: m.time_hour() });
  await user.click(
    within(column(m.time_meridiem())).getByRole("option", {
      name: (half === "am" ? m.time_am : m.time_pm)(),
    }),
  );
  // the digits typed on a column go to the line of that number
  column(m.time_hour()).focus();
  await user.keyboard(hour);
  column(m.time_minute()).focus();
  await user.keyboard(minute);
  await user.click(screen.getByRole("button", { name: m.time_done() }));
  await waitFor(() => expect(screen.queryByRole("listbox", { name: m.time_hour() })).toBeNull());
};

describe("schedule.time-web.06: 오후 7:30 to 9:30 is chosen on the sheet and is the head of the line on the day", () => {
  test("schedule.time-web.06: the page has 종일 first; 시간 지정 opens 시작 and 끝, the end is empty until it is chosen, and the day shows the head", async () => {
    const { user } = await openPlan("독서 모임");
    expect(
      (
        (await screen.findByRole("radio", { name: m.day_all_day() })) as HTMLInputElement
      ).getAttribute("aria-checked"),
    ).toBe("true");
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await rowOf(m.day_time_start(), "오전 9:00"));
    await chooseTime(user, "pm", "7", "30");
    await rowOf(m.day_time_start(), "오후 7:30");
    // the end is empty; turning it on puts an hour after the start on the sheet first
    await user.click(await rowOf(m.day_time_end(), m.time_none()));
    await screen.findByRole("listbox", { name: m.time_hour() });
    expect(chosenIn(m.time_hour())).toBe("8");
    await chooseTime(user, "pm", "9", "30");
    await rowOf(m.day_time_end(), "오후 9:30");
    await user.click(await SAVE());
    // the page leaves for the day, and the head says the time once
    expect(await screen.findByText("오후 7:30 – 9:30")).toBeTruthy();
    await untilSettled();
    const written = mockState().items.find((each) => each.title === "독서 모임");
    expect(written?.when).toEqual({ kind: "timed", start: "19:30", end: "21:30" });
  });

  test("schedule.time-web.06: a 7 typed on the hour column is 오전 7 until 오후 is chosen, and 오후 7 is saved as 19:00, not 7:00", async () => {
    const { user } = await openPlan("저녁 약속");
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await rowOf(m.day_time_start(), "오전 9:00"));
    await screen.findByRole("listbox", { name: m.time_hour() });
    expect([chosenIn(m.time_meridiem()), chosenIn(m.time_hour())]).toEqual([m.time_am(), "9"]);
    column(m.time_hour()).focus();
    await user.keyboard("7");
    expect([chosenIn(m.time_meridiem()), chosenIn(m.time_hour())]).toEqual([m.time_am(), "7"]);
    await user.click(within(column(m.time_meridiem())).getByRole("option", { name: m.time_pm() }));
    expect([chosenIn(m.time_meridiem()), chosenIn(m.time_hour())]).toEqual([m.time_pm(), "7"]);
    await user.click(screen.getByRole("button", { name: m.time_done() }));
    await rowOf(m.day_time_start(), "오후 7:00");
    await user.click(await SAVE());
    await untilSettled();
    expect(mockState().items.find((each) => each.title === "저녁 약속")?.when).toEqual({
      kind: "timed",
      start: "19:00",
    });
  });

  test("schedule.time-web.06: a start with no end is saved with no end", async () => {
    const { user } = await openPlan("아침 산책");
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await SAVE());
    expect(await screen.findByText("오전 9:00")).toBeTruthy();
    await untilSettled();
    expect(mockState().items.find((each) => each.title === "아침 산책")?.when).toEqual({
      kind: "timed",
      start: "09:00",
    });
  });
});

describe("schedule.time-web.05: an end that is not after the start is not saved", () => {
  test("schedule.time-web.05: the sentence is under the end, 저장 is off, and nothing is written", async () => {
    const { user } = await openPlan("회의");
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await rowOf(m.day_time_start(), "오전 9:00"));
    await chooseTime(user, "pm", "7", "30");
    await user.click(await rowOf(m.day_time_end(), m.time_none()));
    await chooseTime(user, "pm", "6", "00");
    const end = await rowOf(m.day_time_end(), "오후 6:00");
    expect(await screen.findByText(m.day_end_before_start())).toBeTruthy();
    // the sentence is under the end line
    expect(end.parentElement?.textContent).toContain(m.day_end_before_start());
    const save = await SAVE();
    expect(save.disabled).toBe(true);
    await user.click(save);
    await settle();
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().items.find((each) => each.title === "회의")?.when).toBeUndefined();
    // an end after the start takes the sentence away and turns 저장 on
    await user.click(end);
    await chooseTime(user, "pm", "8", "00");
    await waitFor(() => expect(screen.queryByText(m.day_end_before_start())).toBeNull());
    expect((await SAVE()).disabled).toBe(false);
  });
});

describe("schedule.time-web.18: the sheet's columns are chosen with the keyboard and read by a screen reader", () => {
  test("schedule.time-web.18: three named columns say the time; the arrow keys alone make 오전 9:00 10:00, which is saved", async () => {
    const { user } = await openPlan("일정");
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await rowOf(m.day_time_start(), "오전 9:00"));
    await screen.findByRole("listbox", { name: m.time_hour() });
    expect(screen.getByRole("group", { name: m.time_picker_label() })).toBeTruthy();
    expect([
      chosenIn(m.time_meridiem()),
      chosenIn(m.time_hour()),
      chosenIn(m.time_minute()),
    ]).toEqual([m.time_am(), "9", "00"]);
    // Tab reaches the columns one by one; the arrow keys move the choice of the column that has the focus
    column(m.time_hour()).focus();
    await user.keyboard("{ArrowDown}");
    expect(chosenIn(m.time_hour())).toBe("10");
    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowDown}");
    expect(chosenIn(m.time_hour())).toBe("9");
    await user.keyboard("{ArrowDown}");
    await user.click(screen.getByRole("button", { name: m.time_done() }));
    await rowOf(m.day_time_start(), "오전 10:00");
    await user.click(await SAVE());
    await untilSettled();
    expect(mockState().items.find((each) => each.title === "일정")?.when).toEqual({
      kind: "timed",
      start: "10:00",
    });
  });

  test("schedule.time-web.18: a number past the end of the clock is not taken: 19 typed on the hour column stays at 1", async () => {
    const { user } = await openPlan("일정");
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await rowOf(m.day_time_start(), "오전 9:00"));
    await screen.findByRole("listbox", { name: m.time_hour() });
    column(m.time_hour()).focus();
    await user.keyboard("19");
    expect(chosenIn(m.time_hour())).toBe("1");
    await user.click(screen.getByRole("button", { name: m.time_done() }));
    await rowOf(m.day_time_start(), "오전 1:00");
  });
});

describe("schedule.time-web.19: the last day of several is after the first", () => {
  test("schedule.time-web.19: the days up to the first are not offered, the day after is, and a last day is one plan over several days", async () => {
    const first = later(5);
    const { user } = await openPlan("제주 여행", first);
    await user.click(await rowOf(m.day_end_date(), m.time_none()));
    const sameDay = await screen.findByRole("button", { name: dayName(first) });
    expect((sameDay as HTMLButtonElement).disabled).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: dayName(addDays(first, -1)),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    const next = screen.getByRole("button", {
      name: dayName(addDays(first, 1)),
    }) as HTMLButtonElement;
    expect(next.disabled).toBe(false);
    await user.click(screen.getByRole("button", { name: dayName(addDays(first, 2)) }));
    await rowOf(m.day_end_date(), formatFullDate(addDays(first, 2)));
    await user.click(await SAVE());
    await untilSettled();
    expect(mockState().items.find((each) => each.title === "제주 여행")?.when).toEqual({
      kind: "span",
      to: addDays(first, 2),
    });
  });
});

describe("schedule.time-web.09: an address in a memo is pressed to open", () => {
  test("schedule.time-web.09: an http(s) address is a link to a new tab that cannot reach the app, and a text that is not one is not a link", async () => {
    const { user } = await openPlan("책방");
    await user.click(await screen.findByRole("textbox", { name: m.day_memo_label() }));
    await user.paste(
      "합정 책방 https://example.com/shop. 약도는 www.example.com 과 javascript:alert(1)",
    );
    const links = await screen.findByRole("list", { name: m.day_memo_links() });
    const anchors = within(links).getAllByRole("link");
    expect(anchors).toHaveLength(1);
    const [anchor] = anchors as [HTMLAnchorElement];
    expect(anchor.getAttribute("href")).toBe("https://example.com/shop");
    expect(anchor.getAttribute("target")).toBe("_blank");
    expect(anchor.getAttribute("rel")).toBe("noopener noreferrer");
    // nothing else on the page is a link made of the memo
    expect(
      screen
        .queryAllByRole("link")
        .filter((each) => (each.getAttribute("href") ?? "").includes("javascript")),
    ).toEqual([]);
    // the memo is saved as it was written, lines and all
    await user.click(await SAVE());
    await untilSettled();
    expect(mockState().items.find((each) => each.title === "책방")?.memo).toBe(
      "합정 책방 https://example.com/shop. 약도는 www.example.com 과 javascript:alert(1)",
    );
  });

  test("schedule.time-web.09: a memo with no address has no list of them", async () => {
    await openPlan("일정");
    await screen.findByRole("textbox", { name: m.day_memo_label() });
    expect(screen.queryByRole("list", { name: m.day_memo_links() })).toBeNull();
  });
});

describe("schedule.time-web.10: a memo takes 2,000 characters and no more", () => {
  test("schedule.time-web.10: typed or pasted past the limit it is cut at 2,000, and 2,000 are saved", async () => {
    const { user } = await openPlan("긴 메모");
    const memo = (await screen.findByRole("textbox", {
      name: m.day_memo_label(),
    })) as HTMLTextAreaElement;
    await user.click(memo);
    await user.paste("가".repeat(2100));
    expect(memo.value).toHaveLength(2000);
    await user.type(memo, "나");
    expect(memo.value).toHaveLength(2000);
    expect(memo.value.endsWith("나")).toBe(false);
    await user.click(await SAVE());
    await untilSettled();
    expect(mockState().items.find((each) => each.title === "긴 메모")?.memo).toHaveLength(2000);
  });
});

describe("schedule.time-web.12: a plan that is gone", () => {
  test("schedule.time-web.12: its address says it is gone and leads back to the day", async () => {
    const { user } = await openApp(`/day/${today}/items/${newId("itm")}`);
    expect(await screen.findByText(m.day_gone())).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.day_gone_back() }));
    expect(await theDay()).toBeTruthy();
    expect(window.location.pathname).toBe(`/day/${today}`);
  });
});

describe("schedule.time-web.21: changing only the title leaves the time, the note and the day as they were", () => {
  test("schedule.time-web.21: the write says the title alone, and the plan on the server keeps the rest", async () => {
    const plan = planOf("독서 모임", addDays(today, 2), {
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
    });
    holding(plan);
    const before = mockState().items.length;
    const { user } = await openApp(pageOf(plan));
    const title = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    expect(title.value).toBe("독서 모임");
    expect(
      ((await screen.findByRole("textbox", { name: m.day_memo_label() })) as HTMLTextAreaElement)
        .value,
    ).toBe("합정 책방");
    await rowOf(m.day_time_start(), "오후 7:30");
    await user.clear(title);
    await user.type(title, "독서 토론");
    await user.click(await SAVE());
    await untilSettled();
    const kept = mockState().items.find((each) => each.id === plan.id);
    expect(kept).toMatchObject({
      title: "독서 토론",
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
      placement: { kind: "date", on: addDays(today, 2) },
    });
    // no plan was made and none was moved on
    expect(mockState().items).toHaveLength(before);
  });
});

describe("schedule.time-web.13: 저장, 미루기 and 삭제 stay where they are while the title is changed", () => {
  test("schedule.time-web.13: the same three buttons in the same places of the tree; they are on or off and never come or go", async () => {
    const plan = planOf("방 청소", addDays(today, 2));
    holding(plan);
    const { user } = await openApp(pageOf(plan));
    const title = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    const stand = (node: HTMLElement) => ({
      parent: node.parentElement,
      at: [...(node.parentElement?.children ?? [])].indexOf(node),
      class: node.className,
    });
    const save = button(m.common_save());
    const postpone = button(m.day_postpone());
    const remove = button(m.common_delete());
    const places = [save, postpone, remove].map(stand);
    const state = () => [save.disabled, postpone.disabled, remove.disabled];
    const same = () => {
      expect(button(m.common_save())).toBe(save);
      expect(button(m.day_postpone())).toBe(postpone);
      expect(button(m.common_delete())).toBe(remove);
      expect([save, postpone, remove].map(stand)).toEqual(places);
    };
    // nothing changed: 저장 is off, the other two are on
    expect(state()).toEqual([true, false, false]);
    await user.type(title, "x");
    same();
    expect(state()).toEqual([false, false, false]);
    // the title emptied: 저장 is off and the sentence is over it; the page has not moved a button
    await user.clear(title);
    same();
    expect(state()).toEqual([true, false, false]);
    expect(await screen.findByText(m.errors_title_required())).toBeTruthy();
    // the place of the sentence is held: it is the same line whether it says something or not
    const line = screen.getByText(m.errors_title_required());
    // typed back to what it was: off again, same places
    await user.type(title, "방 청소");
    same();
    expect(state()).toEqual([true, false, false]);
    expect(line.textContent).toBe("");
    expect(line.isConnected).toBe(true);
  });
});

describe("schedule.time-web.14: a plan whose day is past keeps its day and can be postponed", () => {
  test("schedule.time-web.14: the date line is locked and says so, 미루기 is on, 저장 is off while nothing is changed, and the three are in their places", async () => {
    const plan = planOf("지난 일정", addDays(today, -3));
    holding(plan);
    const { user } = await openApp(pageOf(plan));
    const dateRow = (await screen.findByRole("button", {
      name: new RegExp(`^${m.day_date_label()} `),
    })) as HTMLButtonElement;
    expect(dateRow.disabled).toBe(true);
    expect(screen.getByText(m.day_date_locked())).toBeTruthy();
    expect([
      button(m.common_save()).disabled,
      button(m.day_postpone()).disabled,
      button(m.common_delete()).disabled,
    ]).toEqual([true, false, false]);
    // the time and the note are still the person's to change
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    expect(button(m.common_save()).disabled).toBe(false);
    await user.click(button(m.day_postpone()));
    expect(await screen.findByText(m.deferral_tomorrow())).toBeTruthy();
  });

  test("schedule.time-web.14: a refused change of the day says the same sentence where the day shows what was refused", async () => {
    const plan = planOf("지난 일정", addDays(today, -3));
    holding(plan);
    await deviceOf("usr_seed001").rejected.add({
      owner: "usr_seed001",
      operation: "plan-items.update",
      input: { id: plan.id, placement: { kind: "date", on: today }, today },
      code: "PLAN_ITEM_CONFLICT",
      reason: "date-locked",
      message: "x",
      createdAt: Date.now(),
    });
    await openApp(`/day/${today}`);
    const day = await theDay();
    expect(await within(day).findByText(m.day_date_locked())).toBeTruthy();
  });
});

describe("schedule.time-web.15: the day of a plan is changed in place", () => {
  test("schedule.time-web.15: it is on the new day, nothing is left on the old one, and no plan was made", async () => {
    const from = later(10);
    const to = later(12);
    const plan = planOf("옮길 일정", from);
    holding(plan);
    const before = mockState().items.length;
    const { user } = await openApp(pageOf(plan));
    await user.click(
      await screen.findByRole("button", {
        name: new RegExp(`^${m.day_date_label()} ${formatFullDate(from)}`),
      }),
    );
    await user.click(await screen.findByRole("button", { name: dayName(to) }));
    await screen.findByRole("button", {
      name: new RegExp(`^${m.day_date_label()} ${formatFullDate(to)}`),
    });
    await user.click(await SAVE());
    await untilSettled();
    const items = mockState().items;
    expect(items).toHaveLength(before);
    const moved = items.find((each) => each.id === plan.id);
    expect(moved).toMatchObject({ placement: { kind: "date", on: to } });
    expect(moved?.movedTo).toBeUndefined();
    // the old day has no trace of it, the new one has the plan. The app that saved reads the old day again and keeps the
    // read for the next launch (the store has the day as it is now): that is waited for, as a person who closes the app
    // a moment later and opens it again would have it
    await waitFor(() => expect(screen.queryByText("옮길 일정")).toBeNull());
    await settle(600);
    await openApp(`/day/${from}`);
    const old = await theDay(from);
    await within(old).findByRole("textbox", { name: m.day_add() });
    expect(within(old).queryByText("옮길 일정")).toBeNull();
    await openApp(`/day/${to}`);
    expect(await within(await theDay(to)).findByText("옮길 일정")).toBeTruthy();
  });
});

describe("schedule.time-web.16: a plan that is done has nothing to postpone", () => {
  test("schedule.time-web.16: 미루기 is not drawn and its place is held, so 삭제 stands where it does on a plan that is open; the date is not changed", async () => {
    const open = planOf("열린 일정", addDays(today, 2));
    const done = planOf("끝낸 일정", addDays(today, 2), { outcome: "done", doneOn: today });
    holding(open, done);
    await openApp(pageOf(open));
    await screen.findByRole("button", { name: m.common_delete() });
    const asideOpen = button(m.common_delete()).previousElementSibling;
    expect(asideOpen?.textContent).toBe(m.day_postpone());
    await openApp(pageOf(done));
    await screen.findByRole("button", { name: m.common_delete() });
    expect(screen.queryByRole("button", { name: m.day_postpone() })).toBeNull();
    const held = button(m.common_delete()).previousElementSibling as HTMLElement;
    expect(held.getAttribute("aria-hidden")).toBe("true");
    expect(held.className).toBe("h-11");
    expect(held.parentElement?.children).toHaveLength(
      asideOpen?.parentElement?.children.length ?? -1,
    );
    const dateRow = screen.getByRole("button", {
      name: new RegExp(`^${m.day_date_label()} `),
    }) as HTMLButtonElement;
    expect(dateRow.disabled).toBe(true);
    expect(screen.queryByText(m.day_date_locked())).toBeNull();
  });
});

describe("schedule.time-web.20: a plan waiting in 언젠가 has a note", () => {
  test("schedule.time-web.20: the note is written, saved, and read again", async () => {
    const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
    if (waiting === undefined) throw new Error("the plan the test changes is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    const memo = (await screen.findByRole("textbox", {
      name: m.day_memo_label(),
    })) as HTMLTextAreaElement;
    expect(memo.value).toBe("");
    await user.click(memo);
    await user.paste("매장 https://example.com/shoes");
    expect(await screen.findByRole("link", { name: /example\.com\/shoes/ })).toBeTruthy();
    await user.click(await SAVE());
    await untilSettled();
    expect(mockState().items.find((each) => each.id === waiting.id)?.memo).toBe(
      "매장 https://example.com/shoes",
    );
    await openApp(`/someday/${waiting.id}`);
    expect(
      ((await screen.findByRole("textbox", { name: m.day_memo_label() })) as HTMLTextAreaElement)
        .value,
    ).toBe("매장 https://example.com/shoes");
  });
});

describe("schedule.time-web.24: while 저장 is waited for the whole form is locked", () => {
  test("schedule.time-web.24: the date, the time, the last day, the repeat, the category and the memo take nothing and keep what was typed; 저장 keeps its place", async () => {
    const first = later(5);
    const { user } = await openPlan("제주 여행", first);
    const title = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    const memo = screen.getByRole("textbox", { name: m.day_memo_label() }) as HTMLTextAreaElement;
    await user.click(memo);
    await user.paste("숙소는 바닷가");
    await user.click(await rowOf(m.day_end_date(), m.time_none()));
    await user.click(await screen.findByRole("button", { name: dayName(addDays(first, 2)) }));
    await rowOf(m.day_end_date(), formatFullDate(addDays(first, 2)));
    const store = await deviceStopsAnswering();
    const save = await SAVE();
    await user.click(save);
    // the device does not answer: 저장 waits, and the form with it
    await waitFor(() => expect(save.getAttribute("data-pending")).not.toBeNull());
    const form = title.closest("form") as HTMLFormElement;
    expect(form.getAttribute("aria-busy")).toBe("true");
    const locked = (element: Element | null): void => {
      expect(element, "a control of the form").not.toBeNull();
      expect(element?.hasAttribute("data-locked")).toBe(true);
      expect(element?.hasAttribute("inert")).toBe(true);
      const native = element instanceof HTMLButtonElement || element instanceof HTMLInputElement;
      if (native && !(element instanceof HTMLInputElement && element.type === "text")) {
        expect(element.disabled || element.getAttribute("aria-disabled") === "true").toBe(true);
      }
    };
    locked(title);
    expect(title.readOnly).toBe(true);
    locked(memo);
    expect(memo.readOnly).toBe(true);
    locked(
      screen.getByRole("button", { name: new RegExp(`^${m.day_date_label()} `), hidden: true }),
    );
    locked(screen.getByRole("radio", { name: m.day_all_day(), hidden: true }));
    locked(screen.getByRole("radio", { name: m.day_timed(), hidden: true }));
    locked(screen.getByRole("button", { name: new RegExp(`^${m.day_end_date()} `), hidden: true }));
    locked(screen.getByRole("button", { name: new RegExp(`^${m.repeat_label()} `), hidden: true }));
    const categories = within(
      screen.getByRole("radiogroup", { name: m.day_category_label(), hidden: true }),
    ).getAllByRole("radio", { hidden: true });
    expect(categories).toHaveLength(5);
    for (const each of categories) locked(each);
    // every control of the form is locked, but the button that is waited for, which is in the bar and keeps its place and its focus
    const controls = form.querySelectorAll(
      "input, textarea, select, button, [role=radio], [role=checkbox]",
    );
    expect([...controls].filter((control) => !control.hasAttribute("data-locked"))).toEqual([]);
    expect(save.hasAttribute("data-locked")).toBe(false);
    expect(save.getAttribute("aria-busy")).toBe("true");
    expect(form.contains(save)).toBe(false);
    // a press or a key on a locked control takes nothing: what was typed stays, and no sheet opens
    await user.type(title, "x");
    expect(title.value).toBe("제주 여행");
    await user.click(
      screen.getByRole("button", { name: new RegExp(`^${m.day_end_date()} `), hidden: true }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    store.answer();
  });
});
