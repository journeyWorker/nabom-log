// @vitest-environment jsdom
import { fireEvent } from "@testing-library/react";
import { expect } from "vite-plus/test";
import { REGIONS } from "@nabom/domain";
import { formatClock, formatClockRange } from "~/shared/lib/clock.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  settle,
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
  past,
  plan,
  scenario,
  today,
  daysOpenAsTimetable,
} from "./support/day-world.ts";

const todos = (): HTMLElement => screen.getByRole("region", { name: m.plan_todos_plan() });

useApp();
daysOpenAsTimetable();

const evening = { kind: "timed", start: "19:30", end: "21:30" } as const;
const BOOK = "독서 모임";

const openPlan = async (title = BOOK) => {
  const { user } = await openApp(dayAt(past));
  const day = await theDayAsDrawn(past);
  await waitFor(() => expect(blocks(day)).toHaveLength(1));
  await user.click(within(day).getByRole("button", { name: m.day_detail({ title }) }));
  return { user, day };
};

scenario(
  "app.plan.01",
  "장소를 적고 저장하면 블록의 시간 옆에 보이고 지도 열기가 그 글로 찾으며 비우면 지도 열기가 없다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    const { user, day } = await openPlan();
    const place = await screen.findByRole("textbox", { name: m.plan_place_label() });
    // a plan with no place has no way to the map
    expect(screen.queryByRole("link", { name: /지도 앱에서 찾아요/ })).toBeNull();
    await user.type(place, "합정 책방");
    const link = screen.getByRole("link", {
      name: m.plan_place_map_label({ place: "합정 책방" }),
    }) as HTMLAnchorElement;
    expect(link.href).toContain(encodeURIComponent("합정 책방"));
    await user.click(screen.getByRole("button", { name: m.common_save() }));
    await untilSettled();
    await waitFor(() => expect(within(day).getByText("합정 책방")).toBeTruthy());
    expect(mockState().items[0]?.place?.text).toBe("합정 책방");
    // emptied, it is no place again and the map is gone
    await user.click(within(day).getByRole("button", { name: m.day_detail({ title: BOOK }) }));
    const again = await screen.findByRole("textbox", { name: m.plan_place_label() });
    expect((again as HTMLInputElement).value).toBe("합정 책방");
    await user.clear(again);
    expect(screen.queryByRole("link", { name: /지도 앱에서 찾아요/ })).toBeNull();
  },
);

scenario(
  "app.plan.02",
  "야외를 켜고 지역을 제주시로 골라 저장한 뒤 다시 열면 둘 다 그대로다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening, place: { text: "합정 책방" } })]);
    const { user, day } = await openPlan();
    const region = REGIONS.find((each) => each.name === "제주시");
    expect(region).toBeDefined();
    await user.click(await screen.findByRole("switch", { name: m.plan_outdoor_label() }));
    await user.click(
      screen.getByRole("button", { name: `${m.plan_region_label()} ${m.plan_region_own()}` }),
    );
    // the list of the settings' place, with its search: the district is found by typing, and pressed
    await user.type(
      await screen.findByRole("combobox", { name: m.weather_region_search() }),
      "제주시",
    );
    await user.click(await screen.findByRole("option", { name: "제주시" }));
    // the sheet goes down in 150ms, and the page is there to press again
    await user.click(await screen.findByRole("button", { name: m.common_save() }));
    await untilSettled();
    expect(mockState().items[0]?.outdoor).toBe(true);
    expect(mockState().items[0]?.place?.region).toBe(region?.code);
    await user.click(
      await within(day).findByRole("button", { name: m.day_detail({ title: BOOK }) }),
    );
    expect(
      (await screen.findByRole("switch", { name: m.plan_outdoor_label() })).getAttribute(
        "aria-checked",
      ),
    ).toBe("true");
    expect(
      await screen.findByRole("button", {
        name: `${m.plan_region_label()} 제주시`,
      }),
    ).toBeTruthy();
  },
);

scenario(
  "app.plan.03",
  "딸린 할 일 둘을 날짜 없이 적고 하나를 체크하면 1/2가 되고 일정의 동그라미는 그대로다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    const { user } = await openPlan();
    const line = await screen.findByRole("textbox", { name: m.plan_todos_add_plan() });
    await user.type(line, "시집 챙기기{Enter}");
    await waitFor(() => expect((line as HTMLInputElement).value).toBe(""));
    await user.type(line, "간식 사기{Enter}");
    expect(
      await within(todos()).findByText(m.plan_todos_count({ done: 0, total: 2 })),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: m.plan_todo_open({ title: "시집 챙기기" }) }),
    );
    expect(
      await within(todos()).findByText(m.plan_todos_count({ done: 1, total: 2 })),
    ).toBeTruthy();
    await untilSettled();
    const [parent, ...kids] = mockState().items;
    // the plan is as it was; two to-dos hang on it with no day, and the one that was checked is done where it is (D69)
    expect(parent?.outcome).toBe("open");
    expect(kids).toHaveLength(2);
    expect(
      kids.every((each) => each.parent !== undefined && each.placement.kind === "someday"),
    ).toBe(true);
    expect(kids.filter((each) => each.outcome === "done")).toHaveLength(1);
  },
);

scenario(
  "app.plan.04",
  "함인 일정의 끝을 5분 뒤로 두 번 옮겨 저장하면 실제 시간과 계획 시간이 나란히 보이고 끝이 시작보다 앞서면 저장이 눌리지 않는다",
  async () => {
    dayHolds(past, [
      plan(past, BOOK, {
        when: evening,
        outcome: "done",
        doneOn: past,
        actual: { start: "19:30", end: "21:30" },
      }),
    ]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    // a block that is on time has no dotted place and no line of the plan
    expect(day.querySelector("[data-slot=planned-place]")).toBeNull();
    // the block is one press: its time is not a button of its own, the plan's page is where the time is set
    await user.click(within(day).getByRole("button", { name: m.day_detail({ title: BOOK }) }));
    await user.click(
      await screen.findByRole("button", { name: `${m.day_time_end()} ${formatClock("21:30")}` }),
    );
    // the head says it is the real time that is set
    expect(await screen.findByText(m.plan_time_title_actual())).toBeTruthy();
    const sheet = within(screen.getByRole("dialog"));
    const later = await sheet.findAllByRole("button", { name: m.plan_time_later() });
    const [startLater, endLater] = later;
    expect(startLater).toBeDefined();
    await user.click(endLater as HTMLElement);
    await user.click(endLater as HTMLElement);
    // the end before the start cannot be saved
    const endField = sheet.getAllByLabelText(
      m.plan_time_field({ what: m.plan_time_end() }),
    )[0] as HTMLInputElement;
    fireEvent.change(endField, { target: { value: "19:00" } });
    expect(
      (sheet.getByRole("button", { name: m.common_save() }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(sheet.getByRole("alert").textContent).toBe(m.plan_time_invalid());
    fireEvent.change(endField, { target: { value: "21:40" } });
    await waitFor(() =>
      expect(
        (sheet.getByRole("button", { name: m.common_save() }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    await user.click(sheet.getByRole("button", { name: m.common_save() }));
    await untilSettled();
    await waitFor(() =>
      expect(
        within(day).getByText(m.plan_actual_plan({ time: formatClockRange("19:30", "21:30") })),
      ).toBeTruthy(),
    );
    expect(within(day).getByText(formatClockRange("19:30", "21:40"))).toBeTruthy();
    expect(mockState().items[0]?.actual).toEqual({ start: "19:30", end: "21:40" });
    // the plan itself is not changed
    expect(mockState().items[0]?.when).toEqual(evening);
  },
);

scenario(
  "app.plan.05",
  "600px부터 오른쪽 단의 놓지 않은 할 일을 눌러 들고 시간 축의 빈 자리를 누르면 그 자리에 한 시간으로 놓인다",
  async () => {
    dayHolds(today, []);
    mockState().items.push({
      ...plan(today, "새 운동화 알아보기", { category: "todo" }),
      placement: { kind: "someday" },
    } as never);
    device.viewport(802, 740);
    const { user } = await openApp(dayAt(today));
    const day = await theDayAsDrawn(today);
    const side = document.querySelector("[data-slot=side-place]") as HTMLElement;
    const row = await within(side).findByRole("button", {
      name: m.plan_side_row({ title: "새 운동화 알아보기" }),
    });
    await user.click(row);
    // the one in hand is said over the axis
    expect(await screen.findByText(m.plan_held())).toBeTruthy();
    await settle(50);
    // the hours say what a press does: they are named `에 놓기` while a to-do is in hand
    await user.click(
      within(day).getByRole("button", { name: m.day_slot_place({ hour: `${m.time_pm()} 2시` }) }),
    );
    await untilSettled();
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    expect(within(day).getByText(formatClockRange("14:00", "15:00"))).toBeTruthy();
    // it left the list and the hand
    await waitFor(() =>
      expect(
        within(side).queryByRole("button", {
          name: m.plan_side_row({ title: "새 운동화 알아보기" }),
        }),
      ).toBeNull(),
    );
    expect(mockState().items.find((each) => each.title === "새 운동화 알아보기")).toBeDefined();
  },
);

scenario(
  "app.plan.07",
  "한 일정에 할 일이 쉰 개이면 쉰한 번째는 적히지 않고 까닭이 한 줄로 보인다",
  async () => {
    const parent = plan(past, BOOK, { when: evening });
    dayHolds(past, [parent]);
    for (let at = 0; at < 50; at += 1)
      mockState().items.push({
        ...plan(past, `할 일 ${at + 1}`, { category: "todo" }),
        placement: { kind: "someday" },
        parent: { kind: "item", id: parent.id },
      } as never);
    const { user } = await openPlan();
    const section = within(await screen.findByRole("region", { name: m.plan_todos_plan() }));
    await section.findByText(m.plan_todos_count({ done: 0, total: 50 }));
    expect(section.getByText(m.plan_todos_full())).toBeTruthy();
    const line = section.getByRole<HTMLInputElement>("textbox", { name: m.plan_todos_add_plan() });
    await user.type(line, "쉰한 번째{Enter}");
    // The rejected title comes back to the writing line; there is no write to wait for.
    await waitFor(() => expect(line.value).toBe("쉰한 번째"));
    expect(mockState().items.filter((each) => each.parent !== undefined)).toHaveLength(50);
    expect(section.queryByText("쉰한 번째")).toBeNull();
  },
);

scenario(
  "app.plan.08",
  "시간 맞추기를 닫았다가 그사이 함이 된 일정을 다시 열면 실제 시간을 고치는 시트다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    const { user } = await openPlan();
    const end = () =>
      screen.findByRole("button", { name: `${m.day_time_end()} ${formatClock("21:30")}` });
    await user.click(await end());
    expect(await screen.findByText(m.plan_time_title_plan())).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText(m.plan_time_title_plan())).toBeNull());
    const column = document.querySelector("[data-slot=column-side]") as HTMLElement;
    await user.click(within(column).getByRole("button", { name: m.day_row_open({ title: BOOK }) }));
    await untilSettled();
    await user.click(
      await screen.findByRole("button", { name: `${m.day_time_start()} ${formatClock("19:30")}` }),
    );
    expect(await screen.findByText(m.plan_time_title_actual())).toBeTruthy();
    expect(screen.queryByText(m.plan_time_title_plan())).toBeNull();
  },
);

scenario(
  "app.plan.10",
  "일정 화면의 시작·끝 줄을 누르면 시간 맞추기가 열린다: 안함이면 계획 시간을, 함이면 실제 시간을 고친다",
  async () => {
    dayHolds(past, [plan(past, BOOK, { when: evening })]);
    const { user } = await openPlan();
    // not done: the end row opens the sheet of the time planned, and what it keeps is on the page at once
    await user.click(
      await screen.findByRole("button", {
        name: `${m.day_time_end()} ${formatClock("21:30")}`,
      }),
    );
    expect(await screen.findByText(m.plan_time_title_plan())).toBeTruthy();
    const later = await screen.findAllByRole("button", { name: m.plan_time_later() });
    await user.click(later[1] as HTMLElement);
    await user.click(later[1] as HTMLElement);
    await user.click(screen.getAllByRole("button", { name: m.common_save() })[0] as HTMLElement);
    await untilSettled();
    expect(mockState().items[0]?.when).toEqual({ kind: "timed", start: "19:30", end: "21:40" });
    expect(
      await screen.findByRole("button", { name: `${m.day_time_end()} ${formatClock("21:40")}` }),
    ).toBeTruthy();
    // done: the start row opens the sheet of the time it really took
    await user.click(
      within(document.querySelector("[data-slot=column-side]") as HTMLElement).getByRole("button", {
        name: m.day_row_open({ title: BOOK }),
      }),
    );
    await untilSettled();
    await user.click(
      await screen.findByRole("button", { name: `${m.day_time_start()} ${formatClock("19:30")}` }),
    );
    expect(await screen.findByText(m.plan_time_title_actual())).toBeTruthy();
  },
);
