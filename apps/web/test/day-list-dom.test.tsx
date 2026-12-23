// @vitest-environment jsdom
import { act, fireEvent } from "@testing-library/react";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  device,
  goTo,
  mockState,
  openApp,
  screen,
  serverIs,
  theDayAsDrawn,
  untilSettled,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import {
  blocks,
  dayAt,
  dayHolds,
  deviceShowsDay,
  hourButton,
  listRows,
  past,
  plan,
  scenario,
  today,
} from "./support/day-world.ts";

useApp();

/** The titles of the day's list, in the order they stand. */
const titles = (day: HTMLElement): ReadonlyArray<string> =>
  listRows(day).map(
    (row) => row.querySelector("[title]")?.getAttribute("title") ?? row.textContent ?? "",
  );

/**
 * A plan written after the ones before it: its id comes after theirs, as the ids of plans a person writes one after the
 * other do (two made in the same millisecond, as a test makes them, would not say which came first). What the app
 * writes during the test has an id of now, after all of them.
 */
let written = 0;
const wrote = (...args: Parameters<typeof plan>) => {
  written += 1;
  const id = `itm_01900000-0000-7000-8000-${String(written).padStart(12, "0")}`;
  return { ...plan(...args), id, chainRoot: id };
};

const timed = (start: string, end: string) => ({ when: { kind: "timed", start, end } }) as const;

/** The day of five plans with no time and, written third, the dentist at half past two. */
const fiveAndOne = () => [
  wrote(past, "빨래", { category: "todo" }),
  wrote(past, "장보기", { category: "todo" }),
  wrote(past, "치과", timed("14:30", "15:30")),
  wrote(past, "방 정리", { category: "todo" }),
  wrote(past, "책 반납", { category: "todo" }),
  wrote(past, "화분 물 주기", { category: "todo" }),
];

const viewChoice = (day: HTMLElement, name: string): HTMLElement =>
  within(within(day).getByRole("radiogroup", { name: m.day_view_label() })).getByRole("radio", {
    name,
  });

scenario(
  "schedule.day-list.01",
  "처음 쓰는 기기에서 하루를 열면 시간을 정한 일 하나와 시간 없는 일 다섯이 루틴 줄 아래 한 목록에 적은 순서로 보이고 시간을 정한 줄은 제목 아래에 시간을 적는다",
  async () => {
    dayHolds(past, fiveAndOne());
    await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(day)).toHaveLength(6));
    expect(titles(day)).toEqual(["빨래", "장보기", "치과", "방 정리", "책 반납", "화분 물 주기"]);
    // the choice of the view says the list is the one shown
    expect(viewChoice(day, m.day_view_list()).getAttribute("aria-checked")).toBe("true");
    expect(viewChoice(day, m.day_view_timetable()).getAttribute("aria-checked")).toBe("false");
    // the routines' line is the head of the list, the rows under it
    const list = day.querySelector("[data-slot=day-list]") as HTMLElement;
    const rows = list.querySelector("[data-slot=list-rows]") as HTMLElement;
    const routines = within(list).getByRole("button", { name: m.routine_make() });
    expect(routines.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // the time is under the title of the plan at a time, and a reader hears it after the title; the others say none
    const dentist = within(day).getByRole("button", { name: m.day_detail({ title: "치과" }) });
    expect(dentist.textContent).toContain("오후 2:30 – 3:30");
    const said = document.getElementById(dentist.getAttribute("aria-describedby") ?? "");
    expect(said?.textContent).toBe("오후 2:30 – 3:30");
    const laundry = within(day).getByRole("button", { name: m.day_detail({ title: "빨래" }) });
    expect(laundry.getAttribute("aria-describedby")).toBeNull();
  },
);

scenario(
  "schedule.day-list.02",
  "목록 보기에는 시간 축도 시간 없는 일을 접은 한 줄도 없고 이른 시각의 일정이 나중에 적혔으면 시간순으로 올라서지 않고 적은 자리에 있다",
  async () => {
    dayHolds(past, [...fiveAndOne(), wrote(past, "아침 운동", timed("07:00", "08:00"))]);
    await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(day)).toHaveLength(7));
    // the seven o'clock plan was written last: it is the last row, not the first by its time
    expect(titles(day).at(-1)).toBe("아침 운동");
    expect(titles(day).indexOf("치과")).toBe(2);
    expect(day.querySelector("[data-slot=time-axis]")).toBeNull();
    expect(blocks(day)).toEqual([]);
    expect(day.querySelector("[data-slot=untimed-band]")).toBeNull();
    expect(day.querySelector("[data-slot=passed-line]")).toBeNull();
    // nothing is folded: no `N개 더`, no line that counts the plans with no time
    expect(within(day).queryByRole("button", { name: /^\d+개 더$/ })).toBeNull();
    expect(within(day).queryByText(m.day_fold_untimed({ done: 0, total: 5 }))).toBeNull();
  },
);

scenario(
  "schedule.day-list.03",
  "목록의 줄은 동그라미로 해내고 누르면 상세가 열리며 왼쪽으로 밀면 미루기 시트가 열리고 일이 없는 날은 루틴 줄과 적는 줄만 있다",
  async () => {
    dayHolds(past, fiveAndOne());
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(day)).toHaveLength(6));
    // the circle of the plan at a time checks it in the list, as a row with no time is checked
    await user.click(within(day).getByRole("button", { name: m.day_row_open({ title: "치과" }) }));
    await within(day).findByRole("button", { name: m.day_row_done({ title: "치과" }) });
    await untilSettled();
    expect(mockState().items.find((item) => item.title === "치과")?.outcome).toBe("done");
    // done, it stays where it stood
    expect(titles(day).indexOf("치과")).toBe(2);
    // a slide to the left of an open row opens the sheet of the postponement
    const row = within(day).getByRole("button", { name: m.day_detail({ title: "장보기" }) });
    fireEvent.pointerDown(row, { pointerId: 1, pointerType: "touch", clientX: 300, clientY: 100 });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 200,
      clientY: 102,
    });
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: "touch", clientX: 200, clientY: 102 });
    await screen.findByRole("button", { name: new RegExp(`^${m.deferral_tomorrow()}`) });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // a press on the row opens its page
    await user.click(
      await within(day).findByRole("button", { name: m.day_detail({ title: "빨래" }) }),
    );
    await waitFor(() => expect(window.location.pathname).toMatch(/\/items\//));

    // a day with nothing on it (one this device never read): the routines' line and the line to write, nothing else
    const free = `${past.slice(0, 8)}20`;
    await openApp(dayAt(free));
    const empty = await theDayAsDrawn(free);
    await within(empty).findByRole("textbox", { name: m.day_add() });
    expect(listRows(empty)).toEqual([]);
    expect(within(empty).getByRole("button", { name: m.routine_make() })).toBeTruthy();
    expect(empty.querySelector("[data-slot=time-axis]")).toBeNull();
  },
);

scenario("schedule.day-list.04", "달력 옆의 하루도 같은 목록이다", async () => {
  dayHolds(today, [
    wrote(today, "빨래", { category: "todo" }),
    wrote(today, "치과", timed("14:30", "15:30")),
  ]);
  device.wide(true);
  await openApp("/calendar");
  const beside = await screen.findByRole("region", { name: /\d+월 \d+일 .요일$/ });
  await waitFor(() => expect(listRows(beside)).toHaveLength(2));
  expect(titles(beside)).toEqual(["빨래", "치과"]);
  expect(beside.querySelector("[data-slot=time-axis]")).toBeNull();
  expect(
    within(beside).getByRole("button", { name: m.day_detail({ title: "치과" }) }).textContent,
  ).toContain("오후 2:30 – 3:30");
});

scenario(
  "schedule.day-list.05",
  "목록 끝의 적는 줄에 우유 사기를 적고 Enter를 누르면 시간 없는 일이 되어 목록의 끝 줄이 된다",
  async () => {
    dayHolds(past, fiveAndOne());
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(day)).toHaveLength(6));
    const field = within(day).getByRole("textbox", { name: m.day_add() });
    // the line to write is after the last row
    const rows = day.querySelector("[data-slot=list-rows]") as HTMLElement;
    expect(rows.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.type(field, "우유 사기{Enter}");
    await waitFor(() => expect(listRows(day)).toHaveLength(7));
    expect(titles(day).at(-1)).toBe("우유 사기");
    expect(document.activeElement).toBe(field);
    await untilSettled();
    const milk = mockState().items.find((item) => item.title === "우유 사기");
    expect(milk?.placement).toEqual({ kind: "date", on: past });
    expect(milk?.when).toBeUndefined();
  },
);

scenario(
  "schedule.day-list.06",
  "새로 적은 줄은 시간을 정한 줄의 앞이나 목록의 가운데에 끼지 않고 끝에 선다",
  async () => {
    // the rows end with a plan at a time early in the morning and a plan of the next day done early on this one (the
    // acorn): a row with no time is put after both, not before the one by its time nor before the acorn
    const next = `${past.slice(0, 8)}16`;
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          wrote(past, "빨래", { category: "todo" }),
          wrote(past, "아침 운동", timed("07:00", "08:00")),
          wrote(next, "책 반납", { category: "todo", outcome: "done", doneOn: past }),
        ] as never;
      },
    });
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(day)).toHaveLength(3));
    expect(titles(day)).toEqual(["빨래", "아침 운동", "책 반납"]);
    const field = within(day).getByRole("textbox", { name: m.day_add() });
    await user.type(field, "우유 사기{Enter}");
    await user.type(field, "택배 받기{Enter}");
    await waitFor(() => expect(listRows(day)).toHaveLength(5));
    expect(titles(day)).toEqual(["빨래", "아침 운동", "책 반납", "우유 사기", "택배 받기"]);
    // what the server answers keeps them so
    await untilSettled();
    expect(titles(day)).toEqual(["빨래", "아침 운동", "책 반납", "우유 사기", "택배 받기"]);
  },
);

scenario(
  "schedule.day-list.07",
  "날짜 줄의 시간표를 누르면 그날의 시간 축이 보이고 목록을 누르면 돌아오며 고른 보기는 다른 날과 앱을 다시 열어도 같다",
  async () => {
    dayHolds(past, fiveAndOne());
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(day)).toHaveLength(6));
    await user.click(viewChoice(day, m.day_view_timetable()));
    // the hours of the day, the plan at a time a block of them, the plans with no time folded to a line under the head, which opens their band
    await waitFor(() => expect(day.querySelector("[data-slot=time-axis]")).not.toBeNull());
    expect(
      blocks(day)
        .map((block) => block.textContent)
        .join(),
    ).toContain("치과");
    const folded = day.querySelector("[data-slot=band-line] button") as HTMLElement;
    expect(folded.textContent).toMatch(new RegExp(`${m.day_fold_expand()}$`));
    expect(day.querySelector("[data-slot=untimed-band]")).toBeNull();
    await user.click(folded);
    expect(day.querySelector("[data-slot=untimed-band]")).not.toBeNull();
    expect(day.querySelector("[data-slot=band-line]")).toBeNull();
    expect(day.querySelector("[data-slot=day-list]:not([inert] *)")).toBeNull();
    expect(viewChoice(day, m.day_view_timetable()).getAttribute("aria-checked")).toBe("true");
    // another day is shown in the same view
    const next = `${past.slice(0, 8)}16`;
    await goTo(dayAt(next));
    const other = await theDayAsDrawn(next);
    await waitFor(() => expect(other.querySelector("[data-slot=time-axis]")).not.toBeNull());
    // the app opened again opens the day in it
    await openApp(dayAt(past));
    const again = await theDayAsDrawn(past);
    await waitFor(() => expect(again.querySelector("[data-slot=time-axis]")).not.toBeNull());
    expect(viewChoice(again, m.day_view_timetable()).getAttribute("aria-checked")).toBe("true");
    // and back to the list, which is kept too
    await user.click(viewChoice(again, m.day_view_list()));
    await waitFor(() => expect(listRows(again)).toHaveLength(6));
    expect(again.querySelector("[data-slot=time-axis]:not([inert] *)")).toBeNull();
    await openApp(dayAt(past));
    const last = await theDayAsDrawn(past);
    await waitFor(() => expect(listRows(last)).toHaveLength(6));
  },
);

scenario(
  "schedule.day-list.09",
  "시간표 보기는 지금의 시간 축 화면 그대로라 빈 자리를 눌러 일정을 넣을 수 있고 다시 목록으로 오면 그 일정이 시간과 함께 목록의 끝 줄에 있다",
  async () => {
    dayHolds(past, [plan(past, "빨래", { category: "todo" })]);
    deviceShowsDay("timetable");
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const hour = await within(day).findByRole("button", {
      name: m.day_slot({ hour: `${m.time_pm()} 2시` }),
    });
    const slot = hourButton(day, `${m.time_pm()} 2시`);
    expect(slot).toBe(hour);
    slot.getBoundingClientRect = () =>
      ({ top: 100, height: 56, bottom: 156, left: 0, right: 300, width: 300 }) as DOMRect;
    act(() => {
      fireEvent.click(slot, { clientY: 110, detail: 1 });
    });
    const field = await within(day).findByRole("textbox", { name: m.day_new_block() });
    await user.type(field, "산책{Enter}");
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    await untilSettled();
    await user.click(viewChoice(day, m.day_view_list()));
    await waitFor(() => expect(listRows(day)).toHaveLength(2));
    expect(titles(day)).toEqual(["빨래", "산책"]);
    expect(
      within(day).getByRole("button", { name: m.day_detail({ title: "산책" }) }).textContent,
    ).toContain("오후 2:00 – 3:00");
  },
);
