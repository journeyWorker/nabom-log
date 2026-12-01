// @vitest-environment jsdom
/**
 * D68, 요일 없는 루틴: the seeded account has 산책, a routine with no weekday. Its circle is on every day's line, a press
 * sticks it (a day that has not come takes none), a sticker from before D68 on a day that is no occurrence asks before it
 * goes, the form chooses weekdays or `요일 없이`, and the growth tab counts the days done.
 */
import type { RoutineState } from "@nabom/domain";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { useScrollEdges } from "~/entities/routine/model/use-scroll-edges.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf, weekdayOf, weekdayShortLabel } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  theDay,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const dayPage = (date = today) => `/day/${date}`;
const WALK = "명상";

describe("the circle of a routine with no weekday", () => {
  test("routine.anyday.11: it is on today's line, a press sticks the day and a second press takes it off", async () => {
    const { user } = await openApp(dayPage());
    await theDay();
    await user.click(
      await screen.findByRole("button", { name: m.routine_row_open({ name: WALK }) }),
    );
    await user.click(
      await screen.findByRole("button", { name: m.routine_row_done({ name: WALK }) }),
    );
    await screen.findByRole("button", { name: m.routine_row_open({ name: WALK }) });
  });

  test("routine.anyday.12: a day that has not come shows it dim and a press does nothing", async () => {
    const { user } = await openApp(dayPage(addDays(today, 1)));
    await theDay();
    // it says why it takes no press: the day has not come
    const circle = await screen.findByRole("button", { name: m.routine_row_ahead({ name: WALK }) });
    expect(screen.getByText(m.routine_ahead_note())).toBeTruthy();
    expect((circle as HTMLButtonElement).disabled).toBe(true);
    await user.click(circle);
    await settle(300);
    expect(screen.queryByRole("button", { name: m.routine_row_done({ name: WALK }) })).toBeNull();
    expect(mockState().routine.stickers.some((sticker) => sticker.on === addDays(today, 1))).toBe(
      false,
    );
  });

  test("routine.anyday.13: a past day, and a day before the routine was made, have it too", async () => {
    const before = addDays(today, -50);
    const { user } = await openApp(dayPage(before));
    await theDay(before);
    const circle = await screen.findByRole("button", { name: m.routine_row_open({ name: WALK }) });
    expect((circle as HTMLButtonElement).disabled).toBe(false);
    await user.click(circle);
    await screen.findByRole("button", { name: m.routine_row_done({ name: WALK }) });
    await waitFor(() =>
      expect(mockState().routine.stickers.some((sticker) => sticker.on === before)).toBe(true),
    );
  });
});

describe("routine.anyday.14: a sticker from before D68 on a day that is no occurrence", () => {
  /** A day in the last week that is not a Tuesday or a Thursday, the days of 스트레칭, and that no rest covers. */
  const offDay = () => {
    for (let back = 1; back < 7; back += 1) {
      const day = addDays(today, -back);
      if (![2, 4].includes(weekdayOf(day))) return day;
    }
    throw new Error("no such day");
  };

  test("routine.anyday.14: it is read as a day done, takes the press with a question, and goes only when the question is answered", async () => {
    const day = offDay();
    serverIs({
      seed: (state) => {
        const stretch = state.routine.routines.find((each) => each.name === "스트레칭");
        if (stretch === undefined) throw new Error("no 스트레칭 in the seed");
        state.routine.rests = state.routine.rests.filter((rest) => rest.routineId !== stretch.id);
        state.routine.stickers = state.routine.stickers.filter(
          (sticker) => !(sticker.routineId === stretch.id && sticker.on === day),
        );
        state.routine.stickers.push({ id: newId("stk"), routineId: stretch.id, on: day });
      },
    });
    const { user } = await openApp(dayPage(day));
    await theDay(day);
    const circle = await screen.findByRole("button", {
      name: m.routine_row_done({ name: "스트레칭" }),
    });
    await user.click(circle);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(m.routine_offplan_title())).toBeTruthy();
    expect(within(dialog).getByText(m.routine_offplan_detail())).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: m.common_cancel() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const stretch = mockState().routine.routines.find((each) => each.name === "스트레칭");
    const stuck = () =>
      mockState().routine.stickers.some(
        (sticker) => sticker.on === day && sticker.routineId === stretch?.id,
      );
    expect(stuck()).toBe(true);
    await user.click(
      screen.getByRole("button", { name: m.routine_row_done({ name: "스트레칭" }) }),
    );
    await user.click(
      await within(await screen.findByRole("alertdialog")).findByRole("button", {
        name: m.routine_offplan_erase(),
      }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: m.routine_row_done({ name: "스트레칭" }) }),
      ).toBeNull(),
    );
    expect(
      screen.queryByRole("button", { name: m.routine_row_open({ name: "스트레칭" }) }),
    ).toBeNull();
    await waitFor(() => expect(stuck()).toBe(false));
  });
});

describe("routine.anyday.15: the form chooses weekdays or 요일 없이", () => {
  test("routine.anyday.15: the two answers clear each other, and the routine is made with no weekday", async () => {
    const { user } = await openApp("/routines/new");
    await user.type(await screen.findByLabelText(m.routine_name_label()), "요가");
    const add = screen.getByRole("button", { name: m.common_add() });
    const none = screen.getByRole("button", { name: m.routine_no_weekday_chip() });
    const monday = screen.getByRole("button", { name: weekdayShortLabel(1) });
    await user.click(monday);
    expect(monday.getAttribute("aria-pressed")).toBe("true");
    await user.click(none);
    expect(none.getAttribute("aria-pressed")).toBe("true");
    expect(monday.getAttribute("aria-pressed")).toBe("false");
    await user.click(monday);
    expect(none.getAttribute("aria-pressed")).toBe("false");
    // a weekday and then none again: back to nothing chosen, which the press says
    await user.click(monday);
    await user.click(add);
    await screen.findByText(m.routine_days_required());
    await user.click(none);
    expect(screen.queryByText(m.routine_days_required())).toBeNull();
    await user.click(add);
    await waitFor(() => {
      const made = mockState().routine.routines.find((each: RoutineState) => each.name === "요가");
      expect(made?.dayRules.at(-1)?.days).toEqual([]);
    });
  });
});

describe("routine.anyday.25: nothing chosen for the weekdays", () => {
  test("routine.anyday.25: the form says why it does not save, and no routine is made", async () => {
    const { user } = await openApp("/routines/new");
    const before = mockState().routine.routines.length;
    await user.type(await screen.findByLabelText(m.routine_name_label()), "요가{Enter}");
    await screen.findByText(m.routine_days_required());
    await settle(300);
    expect(mockState().routine.routines).toHaveLength(before);
  });
});

describe("the month beside the weekdays of a routine", () => {
  const month = () => screen.queryAllByLabelText(m.routine_month_label());

  test("routine.anyday.23: a routine that is changed has its month, whether it has weekdays or none", async () => {
    const { user } = await openApp("/routines");
    const walk = mockState().routine.routines.find((each) => each.name === WALK);
    await user.click(
      await screen.findByRole("button", { name: m.routine_open_routine({ name: WALK }) }),
    );
    await screen.findByLabelText(m.routine_name_label());
    await waitFor(() => expect(month().length).toBeGreaterThan(0));
    expect(walk?.dayRules.at(-1)?.days).toEqual([]);
    await openApp("/routines");
    await user.click(
      await screen.findByRole("button", { name: m.routine_open_routine({ name: "운동" }) }),
    );
    await screen.findByLabelText(m.routine_name_label());
    await waitFor(() => expect(month().length).toBeGreaterThan(0));
  });

  test("routine.anyday.24: a routine that is not made has none with 요일 없이, and has it again with a weekday", async () => {
    const { user } = await openApp("/routines/new");
    await screen.findByLabelText(m.routine_name_label());
    await waitFor(() => expect(month().length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: m.routine_no_weekday_chip() }));
    await waitFor(() => expect(month()).toHaveLength(0));
    await user.click(screen.getByRole("button", { name: weekdayShortLabel(1) }));
    await waitFor(() => expect(month().length).toBeGreaterThan(0));
  });
});

describe("routine.anyday.16: the growth tab counts the days a routine with no weekday was done", () => {
  test("routine.anyday.16: the card says the days, and the routine with weekdays keeps its days of its own", async () => {
    serverIs({
      seed: (state) => {
        const walk = state.routine.routines.find((each) => each.name === WALK);
        if (walk === undefined) throw new Error("no 산책 in the seed");
        state.routine.stickers = state.routine.stickers.filter(
          (each) => each.routineId !== walk.id,
        );
        state.routine.stickers.push({ id: newId("stk"), routineId: walk.id, on: today });
      },
    });
    await openApp(`/growth?m=${today.slice(0, 7)}`);
    await screen.findByText(m.growth_routine_done({ name: WALK, days: 1 }));
  });
});

describe("routine.anyday.20: 루틴 더 해냄 is nowhere", () => {
  test("routine.anyday.20: neither the day's page nor the routines' page has the word or a button for it", async () => {
    await openApp(dayPage());
    await theDay();
    await screen.findByRole("button", { name: m.routine_row_open({ name: WALK }) });
    expect(document.body.textContent).not.toContain("더 해냄");
    await openApp("/routines");
    await screen.findByRole("heading", { name: m.routine_rest(), level: 2 });
    expect(document.body.textContent).not.toContain("더 해냄");
  });
});

describe("routine.anyday.21: a line with more circles than the width has", () => {
  function Row() {
    const edges = useScrollEdges<HTMLUListElement>(0);
    return (
      <ul data-testid="row" ref={edges.ref} onScroll={edges.onScroll} style={edges.style}>
        <li>a</li>
      </ul>
    );
  }
  const sized = (el: HTMLElement, scrollWidth: number, clientWidth: number, left: number) => {
    Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
    Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
    el.scrollLeft = left;
  };

  test("routine.anyday.21: the end that has more behind it fades, a line that fits has no fade, and the line keeps its size", () => {
    const { getByTestId } = render(<Row />);
    const row = getByTestId("row");
    expect(row.style.maskImage).toBe("");
    sized(row, 600, 300, 0);
    fireEvent.scroll(row);
    expect(row.style.maskImage).toContain("calc(100% - 24px)");
    expect(row.style.maskImage).toContain("black 0px");
    sized(row, 600, 300, 300);
    fireEvent.scroll(row);
    expect(row.style.maskImage).toContain("black 24px");
    expect(row.style.maskImage).toContain("black 100%");
    sized(row, 300, 300, 0);
    fireEvent.scroll(row);
    expect(row.style.maskImage).toBe("");
    // the fade is a mask: it adds nothing to the line's own size
    expect(row.style.height).toBe("");
    expect(row.style.width).toBe("");
  });
});
