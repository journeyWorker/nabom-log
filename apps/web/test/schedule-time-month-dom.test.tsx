// @vitest-environment jsdom
import { CONTRACT_VERSION } from "@nabom/contract";
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, partsOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  mockState,
  openApp,
  restoreConnection,
  screen,
  serverIs,
  untilSettled,
  useApp,
  waitFor,
  waitingWrites,
  within,
  theDay,
  goTo,
} from "./support/dom.tsx";
import { seenThenCutOff } from "./support/flows.tsx";

useApp();

const today = todayOf();
const next = shiftMonth(monthOf(today), 1);
const dayOf = (day: number): string => `${next}-${String(day).padStart(2, "0")}`;

const span = (title: string, first: string, last: string): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title,
    category: "appointment",
    placement: { kind: "date", on: first },
    when: { kind: "span", to: last },
    outcome: "open",
    chainRoot: id,
    chainRootOn: first,
  } as PlanItemState;
};

/** The cell of a day of next month, found by the date it says first. */
const cellOf = async (day: number): Promise<HTMLElement> => {
  const { month } = partsOf(dayOf(day));
  return screen.findByRole("button", { name: new RegExp(`^${month}월 ${day}일`) });
};

/** The sizes of the done circles a cell draws (a place's is 20px, a title's 14px). */
const doneMarks = (cell: HTMLElement): ReadonlyArray<string> =>
  [...cell.querySelectorAll<HTMLElement>("[data-slot=kind-circle][data-done]")].map(
    (circle) => circle.style.width,
  );

/** The lines drawn on a cell: one segment for each lane of the month, filled when a band crosses the day. */
const segmentsOf = (cell: HTMLElement): ReadonlyArray<HTMLElement> => [
  ...cell.querySelectorAll<HTMLElement>("span.h-1\\.5"),
];
const filled = (cell: HTMLElement): boolean =>
  segmentsOf(cell).some((segment) => /bg-kind-/.test(segment.className));

describe("schedule.time-web.08: a plan over several days is a band over its cells and a sticker on its last", () => {
  test("schedule.time-web.08: the band is on the three cells, round where it begins and ends; the plan is counted and has its place on the last day only", async () => {
    serverIs({
      empty: true,
      seed: (state) => state.items.push(span("제주 여행", dayOf(5), dayOf(7))),
    });
    await openApp(`/calendar?m=${next}`);
    const cells = {
      4: await cellOf(4),
      5: await cellOf(5),
      6: await cellOf(6),
      7: await cellOf(7),
      8: await cellOf(8),
    };
    expect([4, 5, 6, 7, 8].map((day) => filled(cells[day as 4]))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
    const edge = (day: 5 | 6 | 7) => segmentsOf(cells[day])[0]?.className ?? "";
    expect(edge(5)).toContain("rounded-l-full");
    expect(edge(5)).not.toContain("rounded-r-full");
    expect(edge(6)).not.toMatch(/rounded-(l|r)-full/);
    expect(edge(7)).toContain("rounded-r-full");
    expect(edge(7)).not.toContain("rounded-l-full");
    // a reader is told of the plan on each day it is on; the plan is counted on the last day alone
    for (const day of [5, 6, 7] as const)
      expect(cells[day].getAttribute("aria-label")).toContain(m.calendar_cell_span({ count: 1 }));
    expect(cells[7].getAttribute("aria-label")).toContain(
      m.calendar_cell_label({ month: partsOf(dayOf(7)).month, day: 7, count: 1 }),
    );
    for (const day of [5, 6] as const) {
      expect(cells[day].getAttribute("aria-label")).not.toMatch(/, 일정 \d개/);
    }
    // the place of the plan is one dotted place, on the last day's cell
    expect(cells[7].querySelectorAll("[aria-hidden] > span.size-sticker-cell")).toHaveLength(1);
    expect(cells[5].querySelectorAll("span.size-sticker-cell")).toHaveLength(0);
    expect(cells[6].querySelectorAll("span.size-sticker-cell")).toHaveLength(0);
  });

  test("schedule.time-web.08: the plan is a line on each day with its days written, one check makes one sticker, on the last day", async () => {
    serverIs({
      empty: true,
      seed: (state) => state.items.push(span("제주 여행", dayOf(5), dayOf(7))),
    });
    const { user } = await openApp(`/day/${dayOf(6)}`);
    const day = await theDay();
    const title = m.day_span_title({
      title: "제주 여행",
      from: `${partsOf(dayOf(5)).month}/5`,
      to: `${partsOf(dayOf(7)).month}/7`,
    });
    expect(await within(day).findByText(title)).toBeTruthy();
    // it is not counted on a day between: no plan of its own on the 6th
    expect(day.textContent).not.toContain(m.day_summary_done({ total: 1, done: 0 }));
    await user.click(await within(day).findByLabelText(m.day_row_open({ title: "제주 여행" })));
    await within(await theDay()).findByLabelText(m.day_row_done({ title: "제주 여행" }));
    await untilSettled();
    const done = mockState().items.filter(
      (each) => each.title === "제주 여행" && each.outcome === "done",
    );
    expect(done).toHaveLength(1);
    // the calendar tab opens this month: the plan is in the next one
    await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
    await user.click(await screen.findByRole("button", { name: m.common_next_month() }));
    const last = await cellOf(7);
    await waitFor(() =>
      expect(last.getAttribute("aria-label")).toContain(
        m.calendar_cell_label({ month: partsOf(dayOf(7)).month, day: 7, count: 1 }),
      ),
    );
    // the one check is one done sticker, in the last day's cell (a day ahead's name does not say it: D114): the place's
    // 20px circle, and the 14px mark of its title, which the same cell writes instead from 96px wide
    await waitFor(() => expect(doneMarks(last)).toEqual(["14px", "20px"]));
    for (const day of [5, 6] as const) {
      const cell = await cellOf(day);
      expect(doneMarks(cell)).toEqual([]);
      expect(cell.getAttribute("aria-label")).not.toMatch(/해낸 일/);
    }
  });
});

describe("schedule.time-web.17: with no connection a plan is added and saved with its time and note", () => {
  test("schedule.time-web.17: the day draws them at once, the writes wait on the device, and they go up when the connection is back", async () => {
    await seenThenCutOff("방 정리");
    const { user } = await openApp(`/day/${today}`);
    const day = await theDay();
    const line = await within(day).findByRole("textbox", { name: m.day_add() });
    // the one line, offline
    await user.type(line, "우유 사기{Enter}");
    expect(await within(day).findByText("우유 사기")).toBeTruthy();
    // the page of the plan that was just written, offline: a time and a note
    const created = (await waitingWrites())[0];
    if (created === undefined) throw new Error("the line was not written");
    const made = (created.input as { id: string }).id;
    await goTo(`/day/${today}/items/${made}`);
    await user.click(await screen.findByRole("radio", { name: m.day_timed() }));
    await user.click(await screen.findByRole("textbox", { name: m.day_memo_label() }));
    await user.paste("합정 책방");
    await user.click(await screen.findByRole("button", { name: m.common_save() }));
    const back = await theDay();
    // the time is on the block, and the plan is still the one line, though nothing has gone up
    expect(await within(back).findByText("오전 9:00")).toBeTruthy();
    expect(within(back).getAllByText("우유 사기").length).toBeGreaterThan(0);
    const waiting = await waitingWrites();
    expect(waiting.map((row) => row.operation)).toEqual(["plan-items.create", "plan-items.update"]);
    expect(waiting[1]?.input).toMatchObject({
      id: made,
      when: { kind: "timed", start: "09:00" },
      memo: "합정 책방",
    });
    expect(waiting[0]?.input).not.toHaveProperty("when");
    expect(mockState().items.find((each) => each.title === "우유 사기")).toBeUndefined();

    restoreConnection();
    await untilSettled();
    const kept = mockState().items.find((each) => each.title === "우유 사기");
    expect(kept).toMatchObject({ when: { kind: "timed", start: "09:00" }, memo: "합정 책방" });
    expect(within(await theDay()).getByText("오전 9:00")).toBeTruthy();
  });
});

describe("schedule.time-web.22: the app tells the server which contract it speaks", () => {
  test("schedule.time-web.22: every request carries Nabom-Contract at the version of this build, which is the version of the time and several days", async () => {
    const sent = vi.spyOn(globalThis, "fetch");
    await openApp(`/calendar?m=${monthOf(today)}`);
    await screen.findByRole("group", {
      name: new RegExp(`${partsOf(`${monthOf(today)}-01`).month}월`),
    });
    const headers = sent.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get("Nabom-Contract"),
    );
    sent.mockRestore();
    expect(headers.length).toBeGreaterThan(0);
    expect(new Set(headers.filter((value) => value !== null))).toEqual(
      new Set([String(CONTRACT_VERSION)]),
    );
    expect(CONTRACT_VERSION).toBeGreaterThanOrEqual(2);
  });
});
