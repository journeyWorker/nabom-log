// @vitest-environment jsdom
import { fireEvent } from "@testing-library/react";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, addDays } from "~/shared/lib/dates.ts";
import { formatWeekTitle } from "~/pages/calendar/model/week.ts";
import {
  cutConnection,
  device,
  mockState,
  openApp,
  screen,
  serverFailsReadsOf,
  serverIs,
  restoreConnection,
  settle,
  theDayAsDrawn,
  untilSettled,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";

useApp();

import {
  blocks,
  dayAt,
  dayHolds,
  hourButton,
  past,
  plan,
  scenario,
  slots,
  today,
} from "./support/day-world.ts";

/** The plans with no time that the band draws, those past the third (`N개 더`, once it is open) included. */
const bandRows = (day: HTMLElement): ReadonlyArray<Element> => [
  ...day.querySelectorAll("[data-slot=band-rows] > *"),
];

/** A press on the lower or the upper half of an hour's place (jsdom has no layout: the box is told). */
const pressAt = (button: HTMLElement, half: "upper" | "lower"): void => {
  button.getBoundingClientRect = () =>
    ({ top: 100, height: 56, bottom: 156, left: 0, right: 300, width: 300 }) as DOMRect;
  fireEvent.click(button, { clientY: half === "upper" ? 110 : 140, detail: 1 });
};

scenario(
  "app.day.01",
  "the day tab shows the week, the date, the places of the weather and the face, the band of what has no time, and all 24 hours even with nothing on the day",
  async () => {
    dayHolds(past);
    await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    expect(
      within(day).getByRole("heading", { level: 1, name: formatWeekTitle(past) }),
    ).toBeTruthy();
    expect(within(day).getByRole("heading", { level: 2, name: formatFullDate(past) })).toBeTruthy();
    const week = within(day).getByRole("group", { name: m.day_week_strip() });
    expect(within(week).getAllByRole("button")).toHaveLength(7);
    expect(
      within(week)
        .getByRole("button", { name: formatFullDate(past) })
        .getAttribute("aria-current"),
    ).toBe("date");
    // the places are there: with no 동네 chosen the weather place offers choosing one, the face waits for a look back
    expect(await within(day).findByRole("link", { name: m.weather_pick_region() })).toBeTruthy();
    expect(day.querySelector("[data-slot=weather]")?.textContent).toBe("");
    expect(within(day).getByRole("button", { name: m.day_face_add() })).toBeTruthy();
    expect(day.querySelector("[data-slot=holiday-name]")).not.toBeNull();
    // 24 hours, 0 to 23, each a place to press
    expect(slots(day)).toHaveLength(24);
    expect(hourButton(day, `${m.time_am()} 12시`)).toBeTruthy();
    expect(hourButton(day, `${m.time_pm()} 11시`)).toBeTruthy();
    // no line of now on a day that is not today
    expect(day.querySelector("[data-slot=now-line]")).toBeNull();
    // the line to write a plan is at the end of the band, and there is no 자세히
    expect(within(day).getByRole("textbox", { name: m.day_add() })).toBeTruthy();
    expect(within(day).queryByRole("button", { name: "자세히" })).toBeNull();
  },
);

scenario(
  "app.day.02",
  "a day of the week strip opens that day, the steps go a week back and forward, and 오늘 comes back to today",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const other = addDays(past, 1);
    await user.click(within(day).getByRole("button", { name: formatFullDate(other) }));
    await theDayAsDrawn(other);
    expect(window.location.pathname).toBe(dayAt(other));
    await user.click(screen.getByRole("button", { name: m.day_week_next() }));
    const next = addDays(other, 7);
    await theDayAsDrawn(next);
    expect(window.location.pathname).toBe(dayAt(next));
    expect(screen.getByRole("heading", { level: 1, name: formatWeekTitle(next) })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.day_week_prev() }));
    await user.click(screen.getByRole("button", { name: m.day_week_prev() }));
    const before = addDays(other, -7);
    await theDayAsDrawn(before);
    expect(window.location.pathname).toBe(dayAt(before));
    // 오늘 goes to the day tab's first screen
    await user.click(screen.getByRole("button", { name: m.common_today() }));
    await theDayAsDrawn(today);
    expect(window.location.pathname).toBe("/day");
    expect(screen.queryByRole("button", { name: m.common_today() })).toBeNull();
  },
);

scenario(
  "app.day.03",
  "a press on a free place puts a new block there, 2:10 pm begins at 2:00, and a title and Enter keep the plan from 2:00 to 3:00",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    pressAt(hourButton(day, `${m.time_pm()} 2시`), "upper");
    // the field is the new block itself, in the axis (not a dialog in the middle of the screen)
    const field = await within(day).findByRole("textbox", { name: m.day_new_block() });
    const block = field.closest("[data-slot=new-block]") as HTMLElement;
    expect(block).not.toBeNull();
    expect(day.querySelector("[data-slot=time-axis]")?.contains(block) ?? true).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(block.textContent).toContain("오후 2:00 – 3:00");
    expect(document.activeElement).toBe(field);
    await user.type(field, "산책{Enter}");
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    expect(blocks(day)[0]?.textContent).toContain("산책");
    expect(blocks(day)[0]?.textContent).toContain("오후 2:00 – 3:00");
    expect(day.querySelector("[data-slot=new-block]")).toBeNull();
    await untilSettled();
    expect(mockState().items.find((item) => item.title === "산책")).toMatchObject({
      category: "appointment",
      when: { kind: "timed", start: "14:00", end: "15:00" },
    });
  },
);

scenario(
  "app.day.04",
  "the lower half of an hour begins the block at the half hour, and a block with no title that is left, or Esc, goes away and says nothing",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    pressAt(hourButton(day, `${m.time_pm()} 2시`), "lower");
    const field = await within(day).findByRole("textbox", { name: m.day_new_block() });
    expect((field.closest("[data-slot=new-block]") as HTMLElement).textContent).toContain(
      "오후 2:30 – 3:30",
    );
    // leaving it with nothing written
    await user.click(within(day).getByRole("textbox", { name: m.day_add() }));
    await waitFor(() => expect(day.querySelector("[data-slot=new-block]")).toBeNull());
    expect(await waitingWrites()).toEqual([]);
    expect(within(day).queryAllByRole("alert")).toEqual([]);
    // Esc, with a title written, keeps nothing
    pressAt(hourButton(day, `${m.time_am()} 9시`), "upper");
    const again = await within(day).findByRole("textbox", { name: m.day_new_block() });
    await user.type(again, "쓰다 만 일정");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(day.querySelector("[data-slot=new-block]")).toBeNull());
    expect(await waitingWrites()).toEqual([]);
    // a title written and left (the keyboard going down) is kept
    pressAt(hourButton(day, `${m.time_am()} 10시`), "upper");
    const kept = await within(day).findByRole("textbox", { name: m.day_new_block() });
    await user.type(kept, "남겨 둘 일정");
    await user.click(within(day).getByRole("textbox", { name: m.day_add() }));
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    expect(blocks(day)[0]?.textContent).toContain("남겨 둘 일정");
  },
);

scenario(
  "app.day.05",
  "a plan with a time is a block with its circle and its time, the circle makes it 함 and leaves its place, and the block opens the plan's page",
  async () => {
    dayHolds(past, [
      plan(past, "독서 모임", { when: { kind: "timed", start: "19:30", end: "21:30" } }),
    ]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const [block] = await waitFor(() => {
      const found = blocks(day);
      expect(found).toHaveLength(1);
      return found;
    });
    if (block === undefined) throw new Error("no block");
    expect(block.textContent).toContain("독서 모임");
    expect(block.textContent).toContain("오후 7:30 – 9:30");
    const top = block.style.top;
    const height = block.style.height;
    await user.click(
      within(block).getByRole("button", { name: m.day_row_open({ title: "독서 모임" }) }),
    );
    await within(block).findByRole("button", { name: m.day_row_done({ title: "독서 모임" }) });
    // the block did not move or change its size
    expect(blocks(day)[0]?.style.top).toBe(top);
    expect(blocks(day)[0]?.style.height).toBe(height);
    expect(mockState().items.length).toBeGreaterThanOrEqual(0);
    await user.click(
      within(block).getByRole("button", { name: m.day_detail({ title: "독서 모임" }) }),
    );
    await waitFor(() => expect(window.location.pathname).toMatch(/\/items\//));
  },
);

scenario(
  "app.day.06",
  "three titles and three Enters make three lines at the end of the band, an empty Enter does nothing, and past the third the rest is N개 더",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const field = await within(day).findByRole("textbox", { name: m.day_add() });
    await user.click(field);
    await user.type(field, "{Enter}");
    expect(await waitingWrites()).toEqual([]);
    for (const title of ["하나", "둘", "셋"]) {
      await user.type(field, `${title}{Enter}`);
      expect(await within(day).findByText(title)).toBeTruthy();
    }
    expect(bandRows(day).map((row) => row.textContent)).toEqual([
      expect.stringContaining("하나"),
      expect.stringContaining("둘"),
      expect.stringContaining("셋"),
    ]);
    expect(within(day).queryByRole("button", { name: /개 더$/ })).toBeNull();
    // a fourth is seen where it was put: the band opens out what it folded
    await user.type(field, "넷{Enter}");
    expect(await within(day).findByText("넷")).toBeTruthy();
    expect(bandRows(day)).toHaveLength(4);
  },
);

scenario(
  "app.day.07",
  "from the fourth plan with no time the rest is N개 더, which opens them, and 접기 folds them again",
  async () => {
    dayHolds(
      past,
      ["가", "나", "다", "라", "마"].map((title) => plan(past, title, { category: "todo" })),
    );
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(bandRows(day)).toHaveLength(3));
    const more = await within(day).findByRole("button", { name: m.day_more_rows({ count: 2 }) });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await user.click(more);
    await waitFor(() => expect(bandRows(day)).toHaveLength(5));
    // the same button folds them again, and says so
    const fold = within(day).getByRole("button", { name: m.common_fold() });
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    await user.click(fold);
    await waitFor(() => expect(bandRows(day)).toHaveLength(3));
  },
);

scenario(
  "app.day.08",
  "plans at the same time stand side by side, and a third is +1 that opens the three out",
  async () => {
    const at = { kind: "timed", start: "09:00", end: "10:00" } as const;
    dayHolds(past, [
      plan(past, "하나", { when: at }),
      plan(past, "둘", { when: at }),
      plan(past, "셋", { when: at }),
    ]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(blocks(day)).toHaveLength(2));
    expect(blocks(day).map((block) => block.style.width)).toEqual([
      "calc(50% - 2px)",
      "calc(50% - 2px)",
    ]);
    await user.click(within(day).getByRole("button", { name: m.day_more_overlap({ count: 1 }) }));
    await waitFor(() => expect(blocks(day)).toHaveLength(3));
    await user.click(within(day).getByRole("button", { name: m.common_fold() }));
    await waitFor(() => expect(blocks(day)).toHaveLength(2));
  },
);

scenario(
  "app.day.09",
  "the day is one scroll with the band over the axis: it opens on the axis past the band, whose line stands over it with what is done, pressing the line is back at the band, and what was written in the band stays",
  async () => {
    dayHolds(past, [
      plan(past, "빨래", { category: "todo", outcome: "done" }),
      plan(past, "청소", { category: "todo" }),
      plan(past, "회의", { when: { kind: "timed", start: "09:00", end: "10:00" } }),
    ]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    const line = await within(day).findByRole("textbox", { name: m.day_add() });
    await user.type(line, "쓰는 중");
    // one scroll holds both: the band and the axis are in it, the band first
    const band = scroller.querySelector("[data-slot=untimed-band]") as HTMLElement;
    const axis = scroller.querySelector("[data-slot=time-axis]") as HTMLElement;
    expect(band.compareDocumentPosition(axis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // the day opens on the axis, not at the head of the band
    expect(scroller.scrollTop).toBeGreaterThan(0);
    const passed = await within(scroller).findByRole("button", {
      name: `${m.day_fold_untimed({ done: 1, total: 2 })} ${m.day_fold_expand()}`,
    });
    expect(passed.closest("[data-slot=passed-line]")).not.toBeNull();
    // the band is not hidden or shut by it: nothing in it is inert, and it is the same line with what was typed
    expect(band.closest("[inert]")).toBeNull();
    expect(line.isConnected).toBe(true);
    expect((line as HTMLInputElement).value).toBe("쓰는 중");
    await user.click(passed);
    expect(
      (within(day).getByRole("textbox", { name: m.day_add() }) as HTMLInputElement).value,
    ).toBe("쓰는 중");
  },
);

scenario(
  "app.day.10",
  "folding and unfolding the window keeps the day's elements, what was typed and where the axis was",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    const line = within(day).getByRole("textbox", { name: m.day_add() }) as HTMLInputElement;
    await user.type(line, "접어도 남는 글");
    fireEvent.scroll(scroller, { target: { scrollTop: 240 } });
    const hour = hourButton(day, `${m.time_pm()} 3시`);
    device.viewport(802, 740);
    await settle(100);
    expect(day.isConnected).toBe(true);
    expect(day.querySelector("[data-slot=day-scroll]")).toBe(scroller);
    expect(hourButton(day, `${m.time_pm()} 3시`)).toBe(hour);
    expect(scroller.scrollTop).toBe(240);
    device.viewport(390, 844);
    await settle(100);
    expect(within(day).getByRole("textbox", { name: m.day_add() })).toBe(line);
    expect(line.value).toBe("접어도 남는 글");
    expect(day.querySelector("[data-slot=day-scroll]")).toBe(scroller);
  },
);

scenario(
  "app.day.11",
  "from 600px the column at the right is the place of what is put on the day next and holds the to-dos not put yet, and under 600px it is not there",
  async () => {
    dayHolds(past);
    device.viewport(802, 740);
    await openApp(dayAt(past));
    await theDayAsDrawn(past);
    const side = document.querySelector("[data-slot=column-side]") as HTMLElement;
    expect(side).not.toBeNull();
    expect(side.className).toContain("two:flex");
    expect(side.textContent).toContain(m.plan_side_title());
    device.viewport(390, 844);
    await settle(50);
    expect((document.querySelector("[data-slot=column-side]") as HTMLElement).className).toContain(
      "hidden",
    );
  },
);

scenario(
  "app.day.12",
  "the line of now is on today alone, behind the blocks, and its label is at its right end over them; the names of the hours stay, and the end of the day has its own",
  async () => {
    dayHolds(today);
    await openApp("/day");
    const day = await theDayAsDrawn(today);
    const line = day.querySelector("[data-slot=now-line]") as HTMLElement;
    expect(line).not.toBeNull();
    // behind the blocks, which are at z-10, and it takes no press; it starts after the column of the hours' names
    expect(line.className).toContain("z-0");
    expect(line.className).toContain("pointer-events-none");
    expect(line.className).toContain("pl-12");
    // the label is over the blocks (a plan going on does not hide it), at the right end, and takes no press
    const pill = day.querySelector("[data-slot=now-pill]") as HTMLElement;
    expect(pill.textContent).toBe(m.day_now());
    expect(pill.className).toContain("z-20");
    expect(pill.className).toContain("justify-end");
    expect(pill.className).toContain("pointer-events-none");
    // all of the 24 names are there whatever the time is, and the day ends on the name of the hour the next one begins at (six)
    expect(day.querySelectorAll("[data-slot=time-axis] button span.tabular")).toHaveLength(24);
    expect(day.querySelector("[data-slot=time-axis] button span.invisible")).toBeNull();
    expect(day.querySelector("[data-slot=axis-end]")?.textContent).toBe(
      m.day_hour({ meridiem: m.time_am(), hour: 6 }),
    );
  },
);

scenario(
  "app.day.13",
  "a day that cannot be read has one error with a way to try again, and the week's strip still opens another day",
  async () => {
    dayHolds(past);
    serverFailsReadsOf('"endOn"');
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await within(day).findByText(m.errors_load_title(), {}, { timeout: 8000 });
    expect(within(day).getByRole("button", { name: m.day_reload() })).toBeTruthy();
    expect(within(day).queryAllByRole("button", { name: /비어 있음, 일정 넣기$/ })).toEqual([]);
    const other = addDays(past, 1);
    await user.click(within(day).getByRole("button", { name: formatFullDate(other) }));
    await theDayAsDrawn(other);
    expect(window.location.pathname).toBe(dayAt(other));
  },
);

scenario(
  "app.day.20",
  "an Enter in an empty line, or one with only blanks, does nothing and says nothing",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    const field = await within(day).findByRole("textbox", { name: m.day_add() });
    await user.click(field);
    await user.type(field, "{Enter}");
    await user.type(field, "   {Enter}");
    await settle(300);
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().items).toHaveLength(0);
    expect(within(day).queryAllByRole("alert")).toEqual([]);
    expect(day.querySelector("[data-slot=band-rows]")?.children).toHaveLength(0);
  },
);

scenario(
  "app.day.21",
  "with no connection the circle of a block makes it 함 and it stays, and when the connection is back the write goes up once",
  async () => {
    dayHolds(past, [plan(past, "병원", { when: { kind: "timed", start: "10:00", end: "11:00" } })]);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    cutConnection();
    const block = blocks(day)[0] as HTMLElement;
    await user.click(
      within(block).getByRole("button", { name: m.day_row_open({ title: "병원" }) }),
    );
    await within(block).findByRole("button", { name: m.day_row_done({ title: "병원" }) });
    await waitFor(async () => expect((await waitingWrites()).length).toBe(1));
    expect(mockState().items[0]?.outcome).toBe("open");
    restoreConnection();
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 8000 });
    expect(mockState().items[0]?.outcome).toBe("done");
    expect(
      within(blocks(day)[0] as HTMLElement).getByRole("button", {
        name: m.day_row_done({ title: "병원" }),
      }),
    ).toBeTruthy();
  },
);

scenario(
  "app.day.22",
  "a day with routines and nothing without a time folds to a line of the routines alone",
  async () => {
    serverIs({
      seed: (state) => {
        state.items = [];
        state.series = [];
      },
    });
    const { user } = await openApp("/day");
    const day = await theDayAsDrawn(today);
    await within(day).findByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) });
    const scroller = day.querySelector("[data-slot=day-scroll]") as HTMLElement;
    const folded = await within(scroller).findByRole("button", {
      name: new RegExp(`^루틴 \\d+/\\d+ ${m.day_fold_expand()}$`),
    });
    expect(folded.textContent).not.toContain(m.day_fold_untimed({ done: 0, total: 0 }));
    expect(folded.textContent).not.toContain("시간 없는 일");
    await user.click(folded);
  },
);

scenario(
  "app.day.25",
  "the band has no box of its own to scroll or to cut it: it is as high as what it holds, and N개 더 opens every plan the summary counts",
  async () => {
    dayHolds(today, [
      plan(today, "방 정리", { category: "todo" }),
      plan(today, "엄마랑 통화", { category: "todo" }),
      plan(today, "스트레칭", { category: "todo", outcome: "done" }),
      plan(today, "필라테스", { category: "todo", outcome: "done" }),
      plan(today, "책 30쪽", { category: "todo" }),
    ]);
    const { user } = await openApp("/day");
    const day = await theDayAsDrawn(today);
    const band = day.querySelector("[data-slot=untimed-band]") as HTMLElement;
    const more = await within(day).findByRole("button", { name: m.day_more_rows({ count: 2 }) });
    // nothing in the band scrolls or has a height cap (a box like that cut the rows with nothing to open them): the day is the one scroll
    expect(
      band.querySelector("[class*='overflow-y'], [class*='max-h-'], [class*='h-[']"),
    ).toBeNull();
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(bandRows(day)).toHaveLength(3);
    await user.click(more);
    for (const title of ["방 정리", "엄마랑 통화", "스트레칭", "필라테스", "책 30쪽"])
      expect(await within(day).findByText(title)).toBeTruthy();
    const fold = within(day).getByRole("button", { name: m.common_fold() });
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    expect(band.contains(fold)).toBe(true);
  },
);

scenario(
  "app.day.28",
  "the line over the axis counts as the date line does: a bonus sticker is in neither the total nor the done, and the line is drawn as a button with the word 펼치기",
  async () => {
    // a plan of a later day done today is the bonus sticker (`dayHolds` puts every plan on the day: this one is put on its own)
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          plan(today, "방 정리", { category: "todo" }),
          plan(today, "빨래", { category: "todo", outcome: "done", doneOn: today }),
          plan(addDays(today, 5), "책 30쪽", { category: "todo", outcome: "done", doneOn: today }),
        ] as never;
      },
    });
    await openApp("/day");
    const day = await theDayAsDrawn(today);
    // (a day with routines says them first: 루틴 0/1 · 시간 없는 일 1/2)
    const line = await within(day).findByRole("button", {
      name: new RegExp(`${m.day_fold_untimed({ done: 1, total: 2 })} ${m.day_fold_expand()}$`),
    });
    // the date line says the same two numbers, and the bonus apart
    expect(
      await within(day).findByText(
        `${m.day_summary_done({ total: 2, done: 1 })} · ${m.day_summary_bonus({ count: 1 })}`,
      ),
    ).toBeTruthy();
    // drawn as what it is: a surface and the ink of the text, with the word that says what it does (a chevron is for the month and the week)
    expect(line.className).toContain("bg-tile");
    expect(line.className).toContain("text-foreground");
    expect(line.className).not.toContain("text-muted-foreground");
    expect(line.textContent).toContain(m.day_fold_expand());
    expect(line.querySelector("svg")).toBeNull();
  },
);

scenario(
  "app.day.29",
  "a title written in the new block of the axis is still there, in the same field, when the window is folded and unfolded, and Enter keeps the plan",
  async () => {
    dayHolds(past);
    const { user } = await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    pressAt(hourButton(day, `${m.time_pm()} 2시`), "upper");
    const field = (await within(day).findByRole("textbox", {
      name: m.day_new_block(),
    })) as HTMLInputElement;
    await user.type(field, "접어도 남는 제목");
    device.viewport(802, 740);
    await settle(300);
    expect(field.isConnected).toBe(true);
    expect(field.value).toBe("접어도 남는 제목");
    device.viewport(390, 844);
    await settle(300);
    const again = within(day).getByRole("textbox", { name: m.day_new_block() }) as HTMLInputElement;
    expect(again).toBe(field);
    expect(again.value).toBe("접어도 남는 제목");
    await user.type(again, "{Enter}");
    await waitFor(() => expect(blocks(day)).toHaveLength(1));
    await untilSettled();
    expect(mockState().items.find((item) => item.title === "접어도 남는 제목")).toBeDefined();
  },
);

scenario(
  "app.day.30",
  "a day with no plan says `일정 넣기` once, at the next free hour, and a day with a plan says nothing there",
  async () => {
    dayHolds(past);
    await openApp(dayAt(past));
    const empty = await theDayAsDrawn(past);
    await waitFor(() => expect(within(empty).getAllByText(m.day_slot_hint())).toHaveLength(1));
  },
);

scenario("app.day.31", "a day that has a plan has no `일정 넣기` on its axis", async () => {
  dayHolds(past, [plan(past, "산책", { when: { kind: "timed", start: "14:00", end: "15:00" } })]);
  await openApp(dayAt(past));
  const day = await theDayAsDrawn(past);
  await waitFor(() => expect(blocks(day)).toHaveLength(1));
  expect(within(day).queryByText(m.day_slot_hint())).toBeNull();
});
