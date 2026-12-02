// @vitest-environment jsdom
/**
 * A to-do in hand beside the day (from 600px, `날짜에 놓기`) is let go with Esc as with `그만두기`: the keyboard alone
 * gets out of putting as it gets out of every other choice of the screen. Esc in a layer over the day is the layer's, and
 * one Esc takes one thing (D107): a layer, then a carried row, then the to-do in hand, then the plan's page beside the day.
 */
import { fireEvent } from "@testing-library/react";
import { expect } from "vite-plus/test";
import { daysOpenAsTimetable, dayAt, plan, scenario, today } from "./support/day-world.ts";
import {
  device,
  forgetSentRequests,
  openApp,
  requestsSent,
  screen,
  serverIs,
  settle,
  theDayAsDrawn,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";
import { formatClock } from "~/shared/lib/clock.ts";
import { m } from "~/shared/i18n/index.ts";

useApp();
daysOpenAsTimetable();

const HELD = "[data-slot=held-line]";

scenario(
  "schedule.list-order.39",
  "넓은 화면에서 언젠가 줄을 눌러 손에 든 뒤 Esc를 누르면 그만두기처럼 놓기를 그만둔다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          { ...plan(today, "옷장 정리", { category: "todo" }), placement: { kind: "someday" } },
        ] as never;
      },
    });
    device.viewport(1440, 900);
    const { user } = await openApp("/day");
    const row = await waitFor(() => {
      const found = document.querySelector<HTMLElement>(
        "[data-slot=side-rows] [data-slot=side-row]",
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await user.click(row);
    await waitFor(() => expect(row.getAttribute("aria-pressed")).toBe("true"));
    expect(document.querySelector(HELD)?.textContent).toContain("옷장 정리");
    await user.keyboard("{Escape}");
    await settle(400);
    expect(row.getAttribute("aria-pressed")).toBe("false");
    expect(document.querySelector(HELD)).toBeNull();
  },
);

scenario(
  "schedule.list-order.54",
  "넓은 화면 하루 옆 언젠가 줄은 할 일 탭의 줄처럼 끝에 날짜에 놓기 알약이 있어 그것을 누르면 들고, 제목을 누르면 그 할 일이 열린다",
  async () => {
    const closet = {
      ...plan(today, "옷장 정리", { category: "todo" }),
      placement: { kind: "someday" },
    };
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [closet] as never;
      },
    });
    device.viewport(1440, 900);
    const { user } = await openApp("/day");
    const pill = await screen.findByRole("button", {
      name: m.plan_side_row({ title: "옷장 정리" }),
    });
    /* the same pill as the 할 일 tab's row: its words are `날짜에 놓기`, not the title */
    expect(pill.textContent).toBe(m.someday_promote());
    await user.click(pill);
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: m.plan_side_held({ title: "옷장 정리" }) })
          .getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(document.querySelector(HELD)?.textContent).toContain("옷장 정리");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.querySelector(HELD)).toBeNull());
    /* the title opens the to-do, as on the 할 일 tab */
    await user.click(
      screen.getByRole("button", { name: m.someday_detail({ title: "옷장 정리" }) }),
    );
    await waitFor(() => expect(window.location.pathname).toBe(`/someday/${closet.id}`));
  },
);

const BOOK = "독서 모임";
const EVENING = { kind: "timed", start: "19:30", end: "21:30" } as const;

/** A plan of the evening with the to-dos written under it (`titles`), and a to-do waiting in 언젠가 of its own. */
const bookWith = (...titles: ReadonlyArray<string>) => {
  const book = plan(today, BOOK, { when: EVENING });
  const under = titles.map((title) => ({
    ...plan(today, title, { category: "todo" }),
    placement: { kind: "someday" },
    parent: { kind: "item", id: book.id },
  }));
  const waiting = {
    ...plan(today, "옷장 정리", { category: "todo" }),
    placement: { kind: "someday" },
  };
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [book, ...under, waiting] as never;
    },
  });
};

/** The plan's page is open beside the day (1440px): the day's block was pressed. */
const openBook = async () => {
  device.viewport(1440, 900);
  const { user } = await openApp(dayAt(today));
  const day = await theDayAsDrawn(today);
  await user.click(await within(day).findByRole("button", { name: m.day_detail({ title: BOOK }) }));
  await waitFor(() => expect(window.location.pathname).toMatch(/\/items\//));
  return { user, day };
};

const isHeld = (): boolean => document.querySelector(HELD) !== null;

scenario(
  "schedule.list-order.57",
  "손에 든 할 일이 있는 채로 줄을 끌다가 Esc를 누르면 한 번에 하나씩만 거둔다: 끌던 줄이 먼저 돌아가고, 든 할 일을 놓고, 옆 페이지가 닫힌다",
  async () => {
    bookWith("책 고르기", "간식 사기");
    const { user } = await openBook();
    /* the page's own to-do is in hand: its page stays open beside the day */
    await user.click(
      await screen.findByRole("button", {
        name: (name) => name.startsWith("책 고르기, ") && name.endsWith("놓기"),
      }),
    );
    await waitFor(() => expect(document.querySelector(HELD)?.textContent).toContain("책 고르기"));
    /* another to-do of the page is carried by its handle */
    const row = document.querySelector<HTMLElement>(
      '[data-slot=reorder-row][data-name="간식 사기"]',
    );
    const grip = row?.querySelector<HTMLElement>("[data-slot=row-grip]");
    expect(grip).toBeTruthy();
    forgetSentRequests();
    fireEvent.pointerDown(grip as HTMLElement, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      isPrimary: true,
      clientX: 100,
      clientY: 300,
    });
    for (const y of [305, 312, 320, 330])
      fireEvent.pointerMove(window, {
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        clientX: 100,
        clientY: y,
      });
    await waitFor(() => expect(row?.hasAttribute("data-lifted")).toBe(true));
    /* the first Esc calls the carry off: the row is back and nothing is written, and the to-do is still in hand */
    await user.keyboard("{Escape}");
    await waitFor(() => expect(row?.hasAttribute("data-lifted")).toBe(false));
    await settle(400);
    expect(isHeld(), "the first Esc only called the carry off: the to-do is still in hand").toBe(
      true,
    );
    expect(window.location.pathname).toMatch(/\/items\//);
    /* the second lets go of the to-do, and the page is still beside the day */
    await user.keyboard("{Escape}");
    await waitFor(() => expect(isHeld()).toBe(false));
    expect(window.location.pathname).toMatch(/\/items\//);
    /* the third leaves the page */
    await user.keyboard("{Escape}");
    await waitFor(() => expect(window.location.pathname).not.toMatch(/\/items\//));
    expect(requestsSent().some((request) => !/^(GET|QUERY) /.test(request))).toBe(false);
    expect(await waitingWrites()).toEqual([]);
  },
);

scenario(
  "schedule.list-order.58",
  "시트가 열려 있으면 포커스가 시트 밖(본문)에 있어도 Esc는 시트의 것이고 손에 든 할 일은 그대로다",
  async () => {
    bookWith();
    device.viewport(1440, 900);
    const { user } = await openApp(dayAt(today));
    const day = await theDayAsDrawn(today);
    const side = document.querySelector("[data-slot=side-place]") as HTMLElement;
    await user.click(
      await within(side).findByRole("button", { name: m.plan_side_row({ title: "옷장 정리" }) }),
    );
    await waitFor(() => expect(isHeld()).toBe(true));
    await user.click(
      await within(day).findByRole("button", { name: m.day_detail({ title: BOOK }) }),
    );
    await user.click(
      await screen.findByRole("button", { name: `${m.day_time_end()} ${formatClock("21:30")}` }),
    );
    await screen.findByText(m.plan_time_title_plan());
    /* the focus is not in the sheet (it is on the page's body, as after a press on its backdrop edge or a click on the page) */
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    await user.keyboard("{Escape}");
    await settle(600);
    expect(
      screen.queryByText(m.plan_time_title_plan()),
      "Esc with the focus on the body is the open sheet's: it closes",
    ).toBeNull();
    expect(isHeld(), "the sheet took the Esc: the to-do is still in hand").toBe(true);
    expect(window.location.pathname).toMatch(/\/items\//);
    /* with the sheet gone the next one is the to-do in hand's */
    await user.keyboard("{Escape}");
    await waitFor(() => expect(isHeld()).toBe(false));
    expect(window.location.pathname).toMatch(/\/items\//);
  },
);
