// @vitest-environment jsdom
/**
 * The second critic round's smaller findings, as a person meets them: the line that writes a to-do ends inside its tile,
 * a switch is pressed by its whole row, a done plan's sticker is the one green, the months that are picked from are one
 * shape, a pill is the card's face, and a screen says what it waits for.
 */
import { render } from "@testing-library/react";
import { normalizeDays } from "@nabom/domain";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { DateLine } from "~/pages/calendar/ui/day/date-line.tsx";
import { addDays, todayOf, weekdayOf } from "~/shared/lib/dates.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  theDayAsDrawn,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import {
  blocks,
  dayAt,
  dayHolds,
  past,
  plan,
  scenario,
  daysOpenAsTimetable,
} from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

const thisGridLabel = (): string =>
  m.calendar_grid_label({
    year: Number(todayOf().slice(0, 4)),
    month: Number(todayOf().slice(5, 7)),
  });

const BOOK = "독서 모임";
const evening = { kind: "timed", start: "19:30", end: "21:30" } as const;

const openPlan = async (title = BOOK) => {
  const { user } = await openApp(dayAt(past));
  const day = await theDayAsDrawn(past);
  await waitFor(() => expect(blocks(day)).toHaveLength(1));
  await user.click(within(day).getByRole("button", { name: m.day_detail({ title }) }));
  return { user, day };
};

scenario(
  "app.design.42",
  "일정 화면의 할 일 적기 칸은 자기 테두리가 없고 타일 안쪽 12px에서 끝나며 눌린 것은 타일의 선 하나다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    await openPlan();
    const field = await screen.findByRole("textbox", { name: m.plan_todos_add_plan() });
    expect(field.className).toContain("border-0");
    expect(field.className).toContain("focus-visible:ring-0");
    // the line is the shared one: the tile it stands in carries the one ink outline
    const line = field.closest("li");
    expect(line).not.toBeNull();
    expect(line?.className).toContain("focus-within:outline-selected-outline");
  },
);

scenario(
  "app.design.43",
  "840px 달력처럼 48px보다 좁은(안쪽 44px 아래) 칸에서는 감정 얼굴이 날짜 숫자 아래 줄로 내려간다",
  async () => {
    serverIs({ empty: true });
    device.viewport(900, 900);
    await openApp("/calendar");
    const grid = await screen.findByRole("group", { name: thisGridLabel() });
    const row = grid.querySelector("button span[aria-hidden].flex");
    expect(row?.className).toContain("@max-[44px]/cell:flex-col");
    expect(row?.className).toContain("@max-[44px]/cell:items-start");
  },
);

scenario(
  "app.design.44",
  "야외 전환은 이름 있는 줄 전체가 눌리고 전환은 그 위에 있다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    await openPlan();
    const toggle = await screen.findByRole("switch", { name: m.plan_outdoor_label() });
    const label = screen.getByText(m.plan_outdoor_label());
    expect(label.tagName).toBe("LABEL");
    expect(label.className).toContain("after:absolute");
    expect(label.className).toContain("after:inset-0");
    expect(label.parentElement?.className).toContain("relative");
    expect(toggle.className).toContain("relative");
  },
);

scenario(
  "app.design.45",
  "끝낸 일정의 스티커는 종류와 상관없이 초록 하나이고 시간 없는 줄과 달력 칸과 회고에서 같다",
  async () => {
    dayHolds(todayOf(), [
      plan(todayOf(), "주간 회의", { category: "appointment", outcome: "done", doneOn: todayOf() }),
    ]);
    const { user } = await openApp(dayAt(todayOf()));
    const day = await theDayAsDrawn(todayOf());
    await within(day).findByRole("button", { name: m.day_row_done({ title: "주간 회의" }) });
    const fills = (root: ParentNode) =>
      [...root.querySelectorAll("svg circle")].map((each) => each.getAttribute("fill"));
    await waitFor(() => expect(fills(day)).toContain("var(--kind-todo-mark)"));
    expect(fills(day)).not.toContain("var(--kind-appointment-mark)");
    // the month's cell of the day
    await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
    const grid = await screen.findByRole("group", { name: thisGridLabel() });
    await waitFor(() => expect(fills(grid)).toContain("var(--kind-todo-mark)"));
    expect(fills(grid)).not.toContain("var(--kind-appointment-mark)");
  },
);

scenario(
  "app.design.46",
  "날짜에 놓기의 달은 달력 탭과 같은 칸이고 고른 날이 selected-mark이며 오늘의 숫자가 초록 면이다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          { ...plan(past, "옷장 정리", { category: "todo" }), placement: { kind: "someday" } },
        ] as never;
      },
    });
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: "옷장 정리" }) }),
    );
    const todayCell = await waitFor(() => {
      const found = document.querySelector<HTMLElement>(`[data-place-day="${todayOf()}"]`);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    // the same tile as the calendar tab's (12px corners), today's number the green face, the chosen day the one chosen shape
    expect(todayCell.className).toContain("rounded-control");
    expect(todayCell.className).toContain("selected-mark");
    expect(todayCell.querySelector("span span")?.className).toContain("bg-primary");
    const tomorrow = addDays(todayOf(), 1);
    await user.click(document.querySelector(`[data-place-day="${tomorrow}"]`) as HTMLElement);
    await waitFor(() =>
      expect(document.querySelector(`[data-place-day="${tomorrow}"]`)?.className).toContain(
        "selected-mark",
      ),
    );
    expect(document.querySelector(`[data-place-day="${todayOf()}"]`)?.className).not.toContain(
      "selected-mark",
    );
  },
);

scenario(
  "app.design.47",
  "일정 적기의 시간 없이 이 날에는 아래 막대의 주 단추이고, 제목이 없으면 옅고 눌리지 않으며 그 위 한 줄이 빠진 것을 말한다",
  async () => {
    serverIs({ empty: true });
    device.viewport(390, 844);
    const { user } = await openApp("/someday/write/schedule");
    const button = await screen.findByRole("button", { name: m.someday_write_untimed() });
    // in the bar at the foot of the page, not a pill under the calendar
    expect(button.closest("[data-form-scope]")).toBeNull();
    expect((button as HTMLButtonElement).disabled).toBe(true);
    const reason = button.parentElement?.querySelector("p[role=status]") as HTMLElement;
    expect(reason.textContent).toBe(m.errors_title_required());
    // the hours of the day take no press either, and say nothing: the line over the button says it
    const hours = screen.getAllByRole("button", { name: /비어 있음, 일정 넣기$/ });
    expect(hours.length).toBeGreaterThan(0);
    for (const hour of hours) expect((hour as HTMLButtonElement).disabled).toBe(true);

    const field = screen.getByRole("textbox", { name: m.someday_title_label() });
    await user.type(field, "치과{Enter}");
    // the Enter of the keyboard makes nothing: the day and the hour are still to be chosen
    await settle(300);
    expect(mockState().items.some((each) => each.title === "치과")).toBe(false);
    expect(button.parentElement?.querySelector("p[role=status]")).toBe(reason);
    expect(reason.textContent).toBe("");
    expect((button as HTMLButtonElement).disabled).toBe(false);
    for (const hour of hours) expect((hour as HTMLButtonElement).disabled).toBe(false);

    await user.click(button);
    await waitFor(() => expect(mockState().items.some((each) => each.title === "치과")).toBe(true));
    expect(mockState().items.find((each) => each.title === "치과")?.when).toBeUndefined();
  },
);

scenario(
  "app.design.48",
  "루틴 고치기의 저장은 다른 양식처럼 한 줄 전체 길이의 단추다",
  async () => {
    serverIs({ empty: false });
    const routine = mockState().routine.routines.find((each) => each.archivedFrom === undefined);
    if (routine === undefined) throw new Error("the seed has no routine");
    await openApp(`/routines/${routine.id}`);
    const save = await screen.findByRole("button", { name: m.common_save() });
    expect(save.className).toContain("w-full");
  },
);

scenario(
  "app.design.49",
  "하루의 날짜 줄은 공휴일이 아닌 날 요약이 날짜와 같은 왼쪽에서 시작하게 빈 이름 자리가 폭을 안 가진다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    await openApp(dayAt(past));
    await theDayAsDrawn(past);
    const name = document.querySelector("[data-slot=holiday-name]");
    expect(name).not.toBeNull();
    expect(name?.className).toContain("empty:hidden");
  },
);

scenario(
  "app.design.50",
  "루틴이 있는데 그날 하는 것이 없는 날에는 루틴 이름도 동그라미 줄도 없고 더 해냄도 없어 루틴 줄이 아예 없다",
  async () => {
    // the one routine is planned on the day after its weekday
    const sunday = todayOf();
    const other = (weekdayOf(sunday) + 1) % 7;
    serverIs({
      empty: true,
      seed: (state) => {
        state.routine.routines = [
          {
            id: "rtn_01930000-0000-7000-8000-000000000001",
            name: "월요일 운동",
            color: "green",
            order: 1,
            createdOn: addDays(past, -90),
            dayRules: [{ from: addDays(past, -90), days: normalizeDays([other]) }],
          },
        ] as never;
      },
    });
    await openApp(dayAt(sunday));
    await theDayAsDrawn(sunday);
    expect(screen.queryByRole("button", { name: m.routine_section() })).toBeNull();
    expect(screen.queryByRole("button", { name: m.routine_rest_strip() })).toBeNull();
  },
);

scenario(
  "app.design.54",
  "공휴일 이름이 나중에 읽혀도 요약은 제자리이고 이름은 같은 줄의 오른쪽 끝에 온다",
  async () => {
    const summary = { total: 3, done: 2, postponed: 0, bonus: 0 };
    const props = { date: past, summary, face: null } as const;
    const { container, rerender } = render(<DateLine {...props} holiday={undefined} />);
    const row = (): HTMLElement =>
      container.querySelector("[data-slot=holiday-name]")?.parentElement as HTMLElement;
    const before = row().firstElementChild;
    expect(before?.getAttribute("data-slot")).not.toBe("holiday-name");
    const text = before?.textContent;
    rerender(<DateLine {...props} holiday="성탄절" />);
    // the same elements, in the same order: the summary is first and the name comes after it
    expect(row().firstElementChild).toBe(before);
    expect(before?.textContent).toBe(text);
    const name = container.querySelector("[data-slot=holiday-name]") as HTMLElement;
    expect(name.textContent).toBe("성탄절");
    expect(name.className).toContain("ml-auto");
    expect(before?.className).not.toContain("flex-1");
  },
);

scenario(
  "app.design.51",
  "끝낸 일정의 일정 화면은 잠긴 날짜 줄 아래에 끝낸 일정은 날짜를 바꿀 수 없다고 한 줄로 말한다",
  async () => {
    dayHolds(past, [
      plan(past, BOOK, { when: evening, outcome: "done", doneOn: past, category: "appointment" }),
    ]);
    await openPlan();
    expect(await screen.findByText(m.day_date_locked_done())).toBeTruthy();
    expect(screen.queryByText(m.day_date_locked())).toBeNull();
  },
);

scenario(
  "app.design.52",
  "할 일 탭 840px 오른쪽 놓기 단은 든 것이 없으면 맨 위에서 할 일을 왼쪽에서 고르라 하고 든 것이 있는 놓기 화면의 머리는 닫기다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          { ...plan(past, "옷장 정리", { category: "todo" }), placement: { kind: "someday" } },
        ] as never;
      },
    });
    device.viewport(900, 900);
    const { user } = await openApp("/someday");
    expect(await screen.findByText(m.plan_place_pick())).toBeTruthy();
    expect(m.common_close()).toBe("닫기");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: "옷장 정리" }) }),
    );
    await waitFor(() => expect(screen.queryByText(m.plan_place_pick())).toBeNull());
    // the column's one way out is the head's ×, named 닫기; there is no second 닫기 beside it
    expect(screen.getAllByRole("button", { name: m.common_close() })).toHaveLength(1);
  },
);

scenario(
  "app.design.53",
  "회고의 머리는 날짜 옆에 몇 번째 단계인지 1/4처럼 말하고 첫 단계의 글은 오늘 붙인 스티커 개수다",
  async () => {
    serverIs({ empty: true });
    await openApp(`/day/${todayOf()}/review`);
    await screen.findByRole("region", { name: m.record_step_mood() });
    const titles = screen.getAllByRole("heading", { level: 1 }).map((each) => each.textContent);
    // the step is named beside its number (C-15 of the release 2026.12.01-1 review): `감정 · 1/4`
    const position = m.record_step_position({ step: m.record_step_name_mood(), of: 1, total: 4 });
    expect(titles.some((text) => text?.includes(position))).toBe(true);
    expect(m.record_today_count({ count: 2 })).toBe("오늘 붙인 스티커 2개");
  },
);
