// @vitest-environment jsdom
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { fireEvent, render } from "@testing-library/react";
import { formatClock, formatClockRange } from "~/shared/lib/clock.ts";
import { addDays, formatFullDate } from "~/shared/lib/dates.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  untilSettled,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { blocks, dayAt, plan, scenario, today, daysOpenAsTimetable } from "./support/day-world.ts";
import { DropGhost, overlapsBlock } from "~/entities/plan-item/index.ts";

useApp();
daysOpenAsTimetable();

/** `오후 2시`, as the axis names an hour. */
const hourName = (hour: number): string =>
  `${hour >= 12 ? m.time_pm() : m.time_am()} ${hour % 12 === 0 ? 12 : hour % 12}시`;

const SHOES = "새 운동화 알아보기";
const CLOSET = "옷장 정리";
const BIRTHDAY = "똥구리 생일";

/** A to-do with no day, as the server has it. */
const waiting = (title: string, extra: Record<string, unknown> = {}) =>
  ({
    ...plan(today, title, { category: "todo" }),
    placement: { kind: "someday" },
    ...extra,
  }) as never;

const seed = (...items: ReadonlyArray<unknown>) =>
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [...items] as never;
    },
  });

const slot = (at: number) =>
  screen.findByRole("button", { name: m.day_slot_place({ hour: hourName(at) }) });

scenario(
  "app.place.01",
  "좁은 폭에서 할 일 줄의 날짜에 놓기를 누르면 든 것의 제목이 위에 있는 놓기 화면이 열린다",
  async () => {
    seed(waiting(SHOES));
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: m.plan_sheet_title() }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/someday/place");
    const card = await waitFor(() => {
      const found = document.querySelector("[data-slot=held-card]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(card.textContent).toContain(SHOES);
    // the screen covers the tab bar and has one way out, at its head
    expect(screen.getByRole("button", { name: m.common_back() })).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.common_close() })).toBeNull();
  },
);

scenario(
  "app.place.02",
  "오후 2시 자리를 누르면 그 할 일이 그날 오후 2:00 – 3:00에 놓이고 언젠가에서 빠지며 되돌리기가 언젠가로 돌려놓는다",
  async () => {
    seed(waiting(SHOES));
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }),
    );
    await user.click(await slot(14));
    await untilSettled();
    const put = mockState().items.find(
      (each) => each.title === SHOES && each.placement.kind === "date",
    );
    expect(put?.placement).toEqual({ kind: "date", on: today });
    expect(put?.when).toEqual({ kind: "timed", start: "14:00", end: "15:00" });
    // the plan stands as a block of the day, with the handles at its ends
    expect(document.querySelector("[data-slot=placed-block]")?.textContent).toContain(
      formatClockRange("14:00", "15:00"),
    );
    // another free place moves it there
    await user.click(await slot(16));
    await untilSettled();
    expect(
      mockState().items.find((each) => each.title === SHOES && each.placement.kind === "date")
        ?.when,
    ).toEqual({ kind: "timed", start: "16:00", end: "17:00" });
    // the undo of the toast gives it back to 언젠가
    await user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await untilSettled();
    expect(mockState().items.some((each) => each.placement.kind === "someday")).toBe(true);
  },
);

scenario(
  "app.place.03",
  "둘을 들고 들어가 둘을 놓으면 1 / 2에서 2 / 2로 넘어가고 들어온 화면으로 돌아간다",
  async () => {
    seed(waiting(SHOES), waiting(CLOSET));
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await settle(50);
    // the two are held by the address, in order: the place screen opens on them
    window.history.pushState(
      null,
      "",
      `/someday/place?ids=${mockState()
        .items.map((each) => each.id)
        .join(",")}`,
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
    const card = await waitFor(() => {
      const found = document.querySelector("[data-slot=held-card]") as HTMLElement | null;
      expect(found?.textContent).toContain(m.plan_place_count({ at: 1, total: 2 }));
      return found as HTMLElement;
    });
    expect(card.textContent).toContain(SHOES);
    await user.click(await slot(10));
    await waitFor(() =>
      expect(document.querySelector("[data-slot=held-card]")?.textContent).toContain(
        m.plan_place_count({ at: 2, total: 2 }),
      ),
    );
    await user.click(await slot(13));
    await untilSettled();
    await waitFor(() => expect(window.location.pathname).toBe("/someday"));
    expect(mockState().items.filter((each) => each.placement.kind === "date")).toHaveLength(2);
  },
);

scenario(
  "app.place.04",
  "시간 없이 이 날에는 그날의 시간 없는 일로 놓고 다른 날을 누르면 그날의 일정이 흐리게 보인다",
  async () => {
    const tomorrow = addDays(today, 1);
    seed(
      waiting(SHOES),
      plan(tomorrow, "필라테스", { when: { kind: "timed", start: "11:00", end: "12:00" } }),
    );
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }),
    );
    // the day after today: its plans stand dim on the hours
    const cell = await waitFor(() => {
      const found = document.querySelector(`[data-place-day="${tomorrow}"]`);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await user.click(cell);
    await waitFor(() => expect(document.querySelectorAll("[data-slot=dim-block]")).toHaveLength(1));
    expect(document.querySelector("[data-slot=dim-block]")?.textContent).toBe("필라테스");
    await user.click(await screen.findByRole("button", { name: m.plan_sheet_untimed() }));
    await untilSettled();
    const put = mockState().items.find(
      (each) => each.title === SHOES && each.placement.kind === "date",
    );
    expect(put?.placement).toEqual({ kind: "date", on: tomorrow });
    expect(put?.when).toBeUndefined();
  },
);

scenario(
  "app.place.05",
  "900px에서 할 일 탭의 오른쪽 단은 놓을 자리가 늘 있고 줄을 눌러 든 뒤 빈 자리를 누르면 놓인다",
  async () => {
    seed(waiting(SHOES));
    device.viewport(900, 740);
    const { user } = await openApp("/someday");
    const pane = await waitFor(() => {
      const found = document.querySelector("[data-slot=place-pane]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    // nothing is held: the place is there, with no way out and no free place to press
    expect(within(pane).queryByRole("button", { name: m.common_close() })).toBeNull();
    expect(
      (
        within(pane).getByRole("button", {
          name: m.day_slot_place({ hour: hourName(14) }),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    // the grip of the row (a handle for a finger or a mouse, not a button) is there only beside the place
    expect(document.querySelector("[data-slot=row-grip]")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: m.someday_place({ title: SHOES }) }));
    await user.click(await slot(14));
    await untilSettled();
    expect(
      mockState().items.find((each) => each.title === SHOES && each.placement.kind === "date")
        ?.when,
    ).toEqual({ kind: "timed", start: "14:00", end: "15:00" });
  },
);

scenario(
  "app.place.06",
  "그사이 지워진 할 일을 들고 열면 한 줄과 돌아가는 버튼이 보인다",
  async () => {
    seed(waiting(SHOES));
    device.viewport(390, 844);
    const { user } = await openApp("/someday/place?ids=itm_gone");
    expect(await screen.findByText(m.plan_place_gone())).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.plan_sheet_untimed() })).toBeNull();
    await user.click(screen.getByRole("button", { name: m.plan_place_gone_back() }));
    await waitFor(() => expect(window.location.pathname).toBe("/someday"));
  },
);

scenario(
  "app.place.07",
  "이벤트에 딸린 할 일을 들면 이벤트 이름이 앞에 붙고 고른 날 옆에 이벤트까지 며칠인지 보인다",
  async () => {
    const eventDay = addDays(today, 9);
    const event = {
      ...plan(eventDay, BIRTHDAY, { category: "anniversary" }),
    };
    seed(event, waiting("선물 고르기", { parent: { kind: "item", id: event.id } }));
    device.viewport(390, 844);
    const { user } = await openApp(`/day/${eventDay}/items/${event.id}`);
    await user.click(
      await screen.findByRole("button", {
        name: m.plan_todo_place_aria({ title: "선물 고르기", action: m.plan_todo_place() }),
      }),
    );
    const card = await waitFor(() => {
      const found = document.querySelector("[data-slot=held-card]") as HTMLElement | null;
      expect(found?.textContent).toContain(`${BIRTHDAY} · 선물 고르기`);
      return found as HTMLElement;
    });
    expect(card).toBeTruthy();
    expect(
      await screen.findByText(new RegExp(m.plan_place_before({ title: BIRTHDAY, count: 9 }))),
    ).toBeTruthy();
    // the day of the event has its name under it (in its month: the month steps with the arrows)
    if (document.querySelector(`[data-place-day="${eventDay}"]`) === null)
      await user.click(screen.getByRole("button", { name: m.common_next_month() }));
    expect(document.querySelector(`[data-place-day="${eventDay}"]`)?.textContent).toContain(
      BIRTHDAY,
    );
    // put on the day of the event itself: nothing is refused, the line says so
    await user.click(document.querySelector(`[data-place-day="${eventDay}"]`) as HTMLElement);
    expect(
      await screen.findByText(new RegExp(m.plan_place_same({ title: BIRTHDAY }))),
    ).toBeTruthy();
  },
);

scenario(
  "app.place.08",
  "840px부터의 달력 오른쪽 단에서 블록을 누르면 하루 탭으로 가지 않고 그 단에서 일정이 열린다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          plan(today, "독서 모임", { when: { kind: "timed", start: "19:30", end: "21:30" } }),
        ] as never;
      },
    });
    device.viewport(900, 740);
    const { user } = await openApp("/calendar");
    const day = await screen.findByRole("region", { name: formatFullDate(today) });
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    await user.click(
      within(day).getByRole("button", { name: m.day_detail({ title: "독서 모임" }) }),
    );
    const title = await screen.findByRole("textbox", { name: m.day_title_label() });
    expect((title as HTMLInputElement).value).toBe("독서 모임");
    // the tab stays the calendar, and the plan is in the column at the right
    expect(window.location.pathname).toBe("/calendar");
    expect(window.location.search).toContain("e=");
    expect(document.querySelector("[data-slot=column-side]")?.contains(title)).toBe(true);
    // × closes it and the day is the column again
    await user.click(screen.getByRole("button", { name: m.common_close() }));
    await waitFor(() => expect(window.location.search).not.toContain("e="));
    expect(await screen.findByRole("region", { name: formatFullDate(today) })).toBeTruthy();
    expect(dayAt(today)).toBe(`/day/${today}`);
  },
);

scenario(
  "app.place.09",
  "일정 페이지에서 따로 놓기를 누르면 놓기 화면이 그 할 일을 들고 열린다",
  async () => {
    const parent = plan(today, "독서 모임", {
      when: { kind: "timed", start: "19:30", end: "21:30" },
    });
    seed(parent, waiting("간식 사기", { parent: { kind: "item", id: parent.id } }));
    device.viewport(390, 844);
    const { user } = await openApp(`/day/${today}/items/${parent.id}`);
    await user.click(
      await screen.findByRole("button", {
        name: m.plan_todo_place_aria({ title: "간식 사기", action: m.plan_todo_place_apart() }),
      }),
    );
    await waitFor(() => expect(window.location.pathname).toBe("/someday/place"));
    const card = await waitFor(() => {
      const found = document.querySelector("[data-slot=held-card]") as HTMLElement | null;
      expect(found?.textContent).toContain("간식 사기");
      return found as HTMLElement;
    });
    expect(card).toBeTruthy();
  },
);

scenario(
  "app.place.10",
  "비 소식의 옮기기처럼 날짜가 있는 약속을 들고 열면 고른 날 시간에 놓이고 있던 날에는 옮겨 간 자국이 남는다",
  async () => {
    const appointment = plan(today, "공원 산책", {
      when: { kind: "timed", start: "14:00", end: "15:00" },
    });
    const tomorrow = addDays(today, 1);
    seed(appointment);
    device.viewport(390, 844);
    const { user } = await openApp(
      `/someday/place?ids=${appointment.id}&from=${today}&d=${tomorrow}`,
    );
    const card = await waitFor(() => {
      const found = document.querySelector("[data-slot=held-card]") as HTMLElement | null;
      expect(found?.textContent).toContain("공원 산책");
      return found as HTMLElement;
    });
    expect(card).toBeTruthy();
    await user.click(await slot(16));
    await untilSettled();
    const put = mockState().items.find(
      (each) => each.id !== appointment.id && each.title === "공원 산책",
    );
    expect(put?.placement).toEqual({ kind: "date", on: tomorrow });
    expect(put?.when).toEqual({ kind: "timed", start: "16:00", end: "17:00" });
    expect(mockState().items.find((each) => each.id === appointment.id)?.movedTo).toBeTruthy();
  },
);

scenario(
  "app.place.12",
  "든 할 일의 시간 칸은 하루 보기처럼 그 시에 놓기이고 가리키거나 포커스하면 그 정시의 윤곽이 서며 칸 어디를 눌러도 그 정시에 놓인다",
  async () => {
    seed(waiting(SHOES));
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }),
    );
    // the place says what a press does (`오전 10시에 놓기`), as the day tab's hour does with a to-do in hand
    const ten = await slot(10);
    // the pointer over the hour outlines where it would be put: at the hour
    fireEvent.pointerEnter(ten);
    const ghost = await waitFor(() => {
      const found = document.querySelector("[data-slot=drop-ghost]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(ghost.textContent).toBe(m.plan_drop_at({ time: formatClock("10:00") }));
    fireEvent.pointerLeave(ten);
    await waitFor(() => expect(document.querySelector("[data-slot=drop-ghost]")).toBeNull());
    // the focus says it as the pointer does
    fireEvent.focus(ten);
    await waitFor(() => expect(document.querySelector("[data-slot=drop-ghost]")).not.toBeNull());
    fireEvent.blur(ten);
    // jsdom has no layout: the hours' boxes are told (56px each, 10시 from y=100)
    const eleven = await slot(11);
    ten.getBoundingClientRect = () =>
      ({ top: 100, height: 56, bottom: 156, left: 0, right: 300, width: 300 }) as DOMRect;
    eleven.getBoundingClientRect = () =>
      ({ top: 156, height: 56, bottom: 212, left: 0, right: 300, width: 300 }) as DOMRect;
    const put = () =>
      mockState().items.find((each) => each.title === SHOES && each.placement.kind === "date")
        ?.when;
    // the middle of the hour (its half hour) puts it where the outline said: at the hour
    fireEvent.click(ten, { clientY: 128, detail: 1 });
    await untilSettled();
    expect(put()).toEqual({ kind: "timed", start: "10:00", end: "11:00" });
    // the lowest part of the next hour is that hour, not the line under it
    fireEvent.click(eleven, { clientY: 210, detail: 1 });
    await untilSettled();
    expect(put()).toEqual({ kind: "timed", start: "11:00", end: "12:00" });
  },
);

scenario(
  "app.place.13",
  "끌고 가는 일이 놓일 자리에 이미 일정이 있으면 미리보기가 겹친다고 말한다",
  async () => {
    const here = [{ start: 14 * 60, end: 15 * 60 }];
    expect(overlapsBlock(here, { start: 14 * 60 + 30, end: 15 * 60 + 30 })).toBe(true);
    expect(overlapsBlock(here, { start: 15 * 60, end: 16 * 60 })).toBe(false);
    expect(overlapsBlock(here, { start: 13 * 60, end: 14 * 60 })).toBe(false);
    const view = render(<DropGhost start={14 * 60 + 30} end={15 * 60 + 30} busy z="z-30" />);
    const busy = view.container.querySelector("[data-slot=drop-ghost]") as HTMLElement;
    expect(busy.dataset["busy"]).toBe("");
    expect(busy.textContent).toBe(m.plan_drop_busy({ time: formatClock("14:30") }));
    expect(busy.className).toContain("border-warning-mark");
    view.rerender(<DropGhost start={15 * 60} end={16 * 60} busy={false} z="z-30" />);
    const free = view.container.querySelector("[data-slot=drop-ghost]") as HTMLElement;
    expect(free.dataset["busy"]).toBeUndefined();
    expect(free.textContent).toBe(m.plan_drop_at({ time: formatClock("15:00") }));
  },
);

scenario(
  "schedule.list-order.52",
  "넓은 화면 할 일 탭의 날짜에 놓기 칸은 Esc로 닫혀 그 칸의 ×와 같고 포커스는 그 줄의 날짜에 놓기로 돌아온다",
  async () => {
    seed(waiting(SHOES));
    device.viewport(1440, 900);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }),
    );
    const pane = await screen.findByRole("complementary", { name: m.plan_sheet_title() });
    expect(window.location.pathname).toBe("/someday/place");
    expect(within(pane).getByRole("button", { name: m.common_close() })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(window.location.pathname).toBe("/someday"));
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe(
        m.someday_place({ title: SHOES }),
      ),
    );
  },
);
