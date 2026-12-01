// @vitest-environment jsdom
/**
 * The one calendar (D63) as a person uses it: a day is chosen from it with what is written there in sight, a start and an
 * end are chosen by two presses, a calendar that is only looked at is not pressed, the keyboard moves between days, and the
 * calendars that were its own before it are gone.
 */
import {
  device,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { expect, test } from "vite-plus/test";
import { queryClient } from "~/app/query-client.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { DayCalendar, type Picked } from "~/widgets/day-calendar/index.ts";
import { plan, scenario } from "./support/day-world.ts";

useApp();

const today = todayOf();
const cellOf = (date: string): HTMLElement =>
  document.querySelector(`[data-date="${date}"]`) as HTMLElement;

function RangeProbe({ min }: { readonly min?: string }) {
  const [picked, setPicked] = useState<Picked | undefined>(undefined);
  return (
    <>
      <output data-testid="picked">
        {picked === undefined ? "-" : `${picked.from}~${picked.to ?? ""}`}
      </output>
      <DayCalendar mode="range" selected={picked} onChange={setPicked} min={min} />
    </>
  );
}

const withClient = (child: React.ReactNode) =>
  render(<QueryClientProvider client={queryClient}>{child}</QueryClientProvider>);

scenario(
  "app.calendar.15",
  "일정 적기의 달력에서 날을 누르면 그 날이 selected-mark가 되고 오늘의 숫자는 초록 면이다",
  async () => {
    serverIs({ empty: true });
    device.viewport(390, 844);
    const { user } = await openApp("/someday/write/schedule");
    const tomorrow = addDays(today, 1);
    const cell = await waitFor(() => {
      const found = cellOf(tomorrow);
      expect(found).not.toBeNull();
      return found;
    });
    await user.click(cell);
    await waitFor(() => expect(cellOf(tomorrow).className).toContain("selected-mark"));
    expect(cellOf(today).className).not.toContain("selected-mark");
    expect(cellOf(today).querySelector("span span")?.className).toContain("bg-primary");
    expect(cellOf(tomorrow).getAttribute("aria-current")).toBe("date");
  },
);

scenario("app.calendar.16", "일정 적기의 달력에서 지난 날은 흐리고 눌리지 않는다", async () => {
  serverIs({ empty: true });
  device.viewport(390, 844);
  const { user } = await openApp("/someday/write/schedule");
  const yesterday = addDays(today, -1);
  await waitFor(() => expect(cellOf(today)).not.toBeNull());
  const cell = cellOf(yesterday);
  // the first day of a month has no yesterday in it: the day before today is in the month before, which is drawn too
  expect(cell).not.toBeNull();
  expect((cell as HTMLButtonElement).disabled).toBe(true);
  await user.click(cell);
  expect(cell.className).not.toContain("selected-mark");
  // a past day is quiet, not faded: no tile face of its own and its number in the quiet ink, whole (judge J-5: a faded
  // number fell under 4.5:1 on the dark paper)
  expect(cell.className).not.toContain("opacity-");
  expect(cell.className).not.toContain("bg-tile");
  expect(cell.querySelector(".text-muted-foreground")?.textContent).toBe(
    String(Number(yesterday.slice(8))),
  );
});

scenario(
  "app.calendar.17",
  "고르는 달력의 칸에도 그날 적은 일정이 달력 탭처럼 보인다",
  async () => {
    const tomorrow = addDays(today, 1);
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [plan(tomorrow, "치과", { category: "appointment" })] as never;
      },
    });
    device.viewport(390, 844);
    await openApp("/someday/write/schedule");
    const cell = await waitFor(() => {
      const found = cellOf(tomorrow);
      expect(found.getAttribute("aria-label")).toContain("일정 1개");
      return found;
    });
    // and the day that has nothing written is named for the day alone
    expect(cellOf(addDays(today, 2)).getAttribute("aria-label")).not.toContain("일정");
    expect((cell as HTMLButtonElement).disabled).toBe(false);
  },
);

const cellIn = (root: ParentNode, date: string): HTMLElement =>
  root.querySelector(`[data-date="${date}"]`) as HTMLElement;

scenario(
  "app.calendar.18",
  "여러 날 고르기는 첫 누름이 시작이고 뒤의 날이 끝이며 사이의 날은 card 면이다",
  async () => {
    serverIs({ empty: true });
    // the app is opened for the device it stands on (its store and its reads); the calendar under test is drawn beside it
    await openApp("/calendar");
    const user = userEvent.setup();
    const { container, unmount } = withClient(<RangeProbe />);
    const start = addDays(today, 2);
    const end = addDays(today, 5);
    await waitFor(() => expect(cellIn(container, start)).not.toBeNull());
    const picked = (): string | null | undefined =>
      container.querySelector("[data-testid=picked]")?.textContent;
    await user.click(cellIn(container, start));
    expect(picked()).toBe(`${start}~`);
    await user.click(cellIn(container, end));
    expect(picked()).toBe(`${start}~${end}`);
    await waitFor(() => {
      expect(cellIn(container, start).className).toContain("selected-mark");
      expect(cellIn(container, end).className).toContain("selected-mark");
    });
    for (const between of [addDays(today, 3), addDays(today, 4)]) {
      expect(cellIn(container, between).className).toContain("bg-card");
      expect(cellIn(container, between).className).not.toContain("selected-mark");
    }
    expect(cellIn(container, addDays(today, 6)).className).not.toContain("bg-card");
    unmount();
    await settle();
  },
);

scenario(
  "app.calendar.20",
  "루틴 폼의 달력은 눌리지 않고 요일을 고르면 그 요일의 날에 루틴 색의 고리가 생긴다",
  async () => {
    serverIs({ empty: true });
    device.viewport(390, 844);
    const { user } = await openApp("/routines/new");
    const month = await screen.findByRole("group", { name: m.routine_month_label() });
    expect(month.querySelectorAll("button").length).toBe(0);
    const rings = (): number => month.querySelectorAll("span.border-2").length;
    const before = rings();
    await user.click(await screen.findByRole("button", { name: m.common_weekday_short_1() }));
    await waitFor(() => expect(rings()).toBeGreaterThan(before));
  },
);

scenario("app.calendar.26", "루틴 폼 달력의 칸은 눌러도 아무 일이 없다", async () => {
  serverIs({ empty: true });
  device.viewport(390, 844);
  const { user } = await openApp("/routines/new");
  const month = await screen.findByRole("group", { name: m.routine_month_label() });
  const cell = await waitFor(() => {
    const found = month.querySelector("[data-date]") as HTMLElement | null;
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  await user.click(cell);
  expect(cell.tagName).not.toBe("BUTTON");
  expect(cell.className).not.toContain("selected-mark");
  expect(month.querySelector("[aria-current]")).toBeNull();
});

scenario(
  "app.calendar.21",
  "달력에는 Tab 정지가 하나이고 방향키가 날을 옮기며 Enter가 고른다",
  async () => {
    serverIs({ empty: true });
    device.viewport(390, 844);
    const { user } = await openApp("/someday/write/schedule");
    await waitFor(() => expect(cellOf(today)).not.toBeNull());
    // the page holds one more calendar, folded away in the column of the 할 일 tab; the one in the page is the one pressed
    await screen.findByRole("textbox", { name: m.someday_title_label() });
    const page = document.querySelector("[data-form-scope]") as HTMLElement;
    const stops = (): ReadonlyArray<string | null> =>
      [...page.querySelectorAll<HTMLElement>("[data-date]")]
        .filter((cell) => cell.tabIndex === 0)
        .map((cell) => cell.getAttribute("data-date"));
    expect(stops()).toEqual([today]);
    const inPage = (date: string): HTMLElement => cellIn(page, date);
    inPage(today).focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(document.activeElement).toBe(inPage(addDays(today, 1))));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(document.activeElement).toBe(inPage(addDays(today, 8))));
    await user.keyboard("{Enter}");
    await waitFor(() => expect(inPage(addDays(today, 8)).className).toContain("selected-mark"));
    expect(stops()).toHaveLength(1);
  },
);

test("일정 적기: the title's 완료 and a finger put on the calendar take the focus from the title, so the keyboard leaves the whole month in sight; nothing is made (QA P3-4 of 2026.12.01-1)", async () => {
  serverIs({ empty: true });
  device.viewport(390, 844);
  const { user } = await openApp("/someday/write/schedule");
  const field = await screen.findByRole("textbox", { name: m.someday_title_label() });
  await waitFor(() => expect(cellOf(today)).not.toBeNull());
  expect(field.getAttribute("enterkeyhint")).toBe("done");
  await user.click(field);
  await user.keyboard("치과{Enter}");
  expect(document.activeElement).not.toBe(field);
  expect((field as HTMLInputElement).value).toBe("치과");
  await user.click(field);
  expect(document.activeElement).toBe(field);
  const page = document.querySelector("[data-form-scope]") as HTMLElement;
  fireEvent.pointerDown(cellIn(page, addDays(today, 1)));
  expect(document.activeElement).not.toBe(field);
  await settle();
  expect(mockState().items).toHaveLength(0);
  expect(window.location.pathname).toBe("/someday/write/schedule");
});

scenario(
  "app.calendar.22",
  "다가오는 날은 머리의 글자 단추가 여는 시트이고 단추에 가장 가까운 것의 D-n이 붙는다",
  async () => {
    const soon = addDays(today, 10);
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [plan(soon, "제주 여행", { category: "anniversary" })] as never;
      },
    });
    device.viewport(390, 844);
    const { user } = await openApp("/calendar");
    const button = await screen.findByRole("button", {
      name: new RegExp(`^${m.calendar_upcoming_title()}`),
    });
    await waitFor(() => expect(button.textContent).toContain("D-10"));
    await user.click(button);
    const sheet = await screen.findByRole("dialog");
    expect(await within(sheet).findByText("제주 여행")).toBeTruthy();
  },
);

scenario("app.calendar.28", "머리 단추의 거리는 시트 첫 줄의 거리와 같은 말이다", async () => {
  const tomorrow = addDays(today, 1);
  const later = addDays(today, 20);
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [
        plan(later, "먼 이벤트", { category: "anniversary" }),
        plan(tomorrow, "가까운 이벤트", { category: "anniversary" }),
      ] as never;
    },
  });
  device.viewport(390, 844);
  const { user } = await openApp("/calendar");
  const button = await screen.findByRole("button", {
    name: new RegExp(`^${m.calendar_upcoming_title()}`),
  });
  await waitFor(() => expect(button.textContent).toContain(m.calendar_upcoming_tomorrow()));
  // the nearest day is in the head, the far one is not; 오늘 is the one way to today and is not there while this month is shown
  expect(button.textContent).not.toContain("D-20");
  expect(screen.queryByRole("button", { name: m.common_today() })).toBeNull();
  await user.click(button);
  const sheet = await screen.findByRole("dialog");
  const rows = within(sheet).getAllByRole("button");
  const first = rows[0] as HTMLElement;
  expect(first.textContent).toContain("가까운 이벤트");
  expect(first.textContent).toContain(m.calendar_upcoming_tomorrow());
});

for (const [path, name] of [
  ["/someday/write/schedule", "일정 적기"],
  ["/someday/write/event", "이벤트 적기"],
  ["/routines/new", "루틴 만들기"],
] as const)
  scenario(
    "app.calendar.31",
    `${name}의 달력에도 달력 탭과 같은 머리가 있다: 이전 달과 다음 달`,
    async () => {
      serverIs({ empty: true });
      device.viewport(390, 844);
      await openApp(path);
      expect(
        (await screen.findAllByRole("button", { name: m.common_next_month() })).length,
      ).toBeGreaterThan(0);
      expect(screen.getAllByRole("button", { name: m.common_prev_month() }).length).toBeGreaterThan(
        0,
      );
      // this month is shown: 오늘 is not offered, as in the tab
      expect(screen.queryAllByRole("button", { name: m.common_today() })).toHaveLength(0);
    },
  );

const walk = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

scenario(
  "app.calendar.23",
  "날짜를 고르는 달력이 달력 탭의 달력 하나뿐이고 따로 만든 달력의 파일과 의존이 없다",
  async () => {
    const src = join(__dirname, "../src");
    for (const gone of [
      "shared/ui/date-picker.tsx",
      "shared/ui/calendar.tsx",
      "pages/someday/ui/place-month.tsx",
      "features/routine-form/ui/month-preview.tsx",
      "widgets/app-shell/ui/month-frame.tsx",
    ])
      expect(existsSync(join(src, gone)), gone).toBe(false);
    const files = walk(src).filter((file) => /\.(ts|tsx)$/.test(file));
    const using = files.filter((file) => readFileSync(file, "utf8").includes("react-day-picker"));
    expect(using).toEqual([]);
    const pack = JSON.parse(readFileSync(join(__dirname, "../package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(Object.keys(pack.dependencies)).not.toContain("react-day-picker");
  },
);

test("a calendar that is chosen from says the month in its head once: that month's own line keeps its room and says nothing", async () => {
  serverIs({ empty: true });
  device.viewport(390, 844);
  await openApp("/someday/write/schedule");
  const head = await waitFor(() => {
    const found = document.querySelector("p[aria-live=polite]");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  const lines = [...document.querySelectorAll("p[aria-hidden]")].filter(
    (line) => line.textContent === head.textContent,
  );
  // the line of the month in the window is there for the strip's height, and cannot be seen
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(line.className).toContain("invisible");
});

test("the calendar tab says the month in its head once: the month in the window has its line's room and no name in it (C-17)", async () => {
  serverIs({ empty: true });
  device.viewport(390, 844);
  await openApp("/calendar");
  const head = await screen.findByRole("heading", { level: 1 });
  const lines = await waitFor(() => {
    const found = [...document.querySelectorAll("p[aria-hidden]")].filter(
      (line) => line.textContent === head.textContent,
    );
    expect(found.length).toBeGreaterThan(0);
    return found;
  });
  for (const line of lines) expect(line.className).toContain("invisible");
});
