import type * as Router from "@tanstack/react-router";
import { createElement, isValidElement, type ReactElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { monthNumbersOf } from "~/pages/album/model/month-summary.ts";
import { MonthCards } from "~/pages/growth/ui/month-cards.tsx";
import { MomentCard } from "~/pages/album/ui/moment-card.tsx";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf } from "./support/screen.ts";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  useNavigate: () => navigate,
  Link: ({ to, children }: { to: string; children: unknown }) =>
    createElement("a", { href: to }, children as never),
}));

const today = todayOf();
const thisMonth = monthOf(today);
const lastMonth = shiftMonth(thisMonth, -1);
const noop = () => {};
const plan = (id: string, on: string, outcome = "open") => ({
  id,
  title: id,
  category: "todo",
  placement: { kind: "date", on },
  outcome,
  ...(outcome === "done" ? { doneOn: on } : {}),
});
describe("insight.banner.10: a month has its own numbers", () => {
  test("insight.banner.10: the plans of last month are not counted in this month", () => {
    const first = `${lastMonth}-01`;
    const snapshot = { items: [plan("a", first)], occurrences: [], series: [] } as never;
    expect(monthNumbersOf(snapshot, lastMonth, today).planned).toBe(1);
    expect(monthNumbersOf(snapshot, thisMonth, today).planned).toBe(0);
  });
});

const cardsOf = (counts: { planned: number; done: number }, month: string) =>
  ({
    insight: { month, ...counts, recovered: 0, bonus: 0, routines: [], moods: [] },
    routines: { routines: [], byId: new Map(), status: "success", refetch: noop },
    emotions: { emotions: [], byId: new Map(), status: "success", stale: undefined, refetch: noop },
    recovered: [],
    status: "success",
    insightStatus: "success",
    stale: undefined,
    retry: noop,
  }) as never;
const momentsOf = (months: ReadonlyArray<{ month: string; cards: ReadonlyArray<unknown> }>) =>
  ({
    months,
    status: "success",
    hasMore: false,
    loadingMore: false,
    moreFailed: false,
    stale: undefined,
    loadMore: noop,
    refetch: noop,
  }) as never;
const cardsScreen = (element: ReactElement) => screenOf(element);

describe("insight.growth.08: the numbers of a month", () => {
  test("insight.growth.08: each month shows the line of its own counts", () => {
    const words = (month: string, planned: number, done: number) =>
      wordsOf(
        cardsScreen(
          createElement(MonthCards, {
            month,
            cards: cardsOf({ planned, done }, month),
            moments: momentsOf([{ month, cards: [] }]),
          }),
        ),
      );
    const line = (total: number, done: number) =>
      m.growth_line_planned({ total, done }).replaceAll(" ", "");
    const october = words("2026-10", 12, 10).replaceAll(" ", "");
    const november = words("2026-11", 5, 1).replaceAll(" ", "");
    expect(october).toContain(line(12, 10));
    expect(november).toContain(line(5, 1));
    expect(november).not.toContain(line(12, 10));
  });
});

describe("insight.growth.09: the growth tab that could not be read", () => {
  test("insight.growth.09: the reason and 다시 시도 take the place of the cards", () => {
    const cards = {
      ...(cardsOf({ planned: 1, done: 1 }, thisMonth) as object),
      status: "error",
      insight: undefined,
    } as never;
    const words = wordsOf(
      cardsScreen(createElement(MonthCards, { month: thisMonth, cards, moments: momentsOf([]) })),
    );
    expect(words).toContain(m.growth_card_load_title());
    expect(words).toContain(m.common_retry());
    expect(words).not.toContain(m.growth_card_plans());
  });

  test("insight.growth.09: a month whose counts were read earlier shows them, not the reason, when only another read fails", () => {
    const cards = {
      ...(cardsOf({ planned: 1, done: 1 }, thisMonth) as object),
      status: "error",
    } as never;
    const words = wordsOf(
      cardsScreen(createElement(MonthCards, { month: thisMonth, cards, moments: momentsOf([]) })),
    );
    expect(words).toContain(m.growth_card_plans());
    expect(words).not.toContain(m.growth_card_load_title());
  });
});

describe("insight.growth.10: the first month of an account", () => {
  test("insight.growth.10: one start, 오늘 일정 추가, and no card", () => {
    const html = cardsScreen(
      createElement(MonthCards, {
        month: thisMonth,
        cards: cardsOf({ planned: 0, done: 0 }, thisMonth),
        moments: momentsOf([]),
      }),
    );
    expect(wordsOf(html)).toContain(m.calendar_add_today());
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(wordsOf(html)).not.toContain(m.growth_card_routines());
  });
});

describe("insight.growth.11: an empty month of an account that has records", () => {
  test("insight.growth.11: the same card as the first month, what gathers here and one start: 이번 달 보기 from another month, 오늘 일정 추가 this month; nothing that points at the month", () => {
    const before = screenOf(
      createElement(MonthCards, {
        month: lastMonth,
        cards: cardsOf({ planned: 0, done: 0 }, lastMonth),
        moments: momentsOf([{ month: shiftMonth(lastMonth, -1), cards: [] }]),
      }),
    );
    expect(wordsOf(before)).toContain(m.growth_empty());
    expect(wordsOf(before)).toContain(m.growth_this_month());
    expect(before.match(/<button/g)).toHaveLength(1);
    expect(wordsOf(before)).not.toContain(m.growth_card_routines());
    expect(wordsOf(before)).not.toContain(m.growth_card_moods());
    // this month, when something was kept in an earlier one, is not the first month: it has the card all the same
    const now = screenOf(
      createElement(MonthCards, {
        month: thisMonth,
        cards: cardsOf({ planned: 0, done: 0 }, thisMonth),
        moments: momentsOf([{ month: lastMonth, cards: [] }]),
      }),
    );
    expect(wordsOf(now)).toContain(m.growth_empty());
    expect(wordsOf(now)).toContain(m.calendar_add_today());
    expect(now.match(/<button/g)).toHaveLength(1);
  });
});

describe("insight.moments.05: a card opens its day", () => {
  test("insight.moments.05: pressing it goes to the day's month and date, marked as coming from the growth tab", () => {
    const card = { day: `${lastMonth}-12`, photos: [], morePhotos: 0, diaryLines: ["글"] };
    const element = MomentCard({ card: card as never, onView: () => undefined }) as ReactElement<{
      children: ReadonlyArray<unknown>;
    }>;
    /* the words of the card are the press that opens the day (a card with no photo has no pile before them) */
    const button = element.props.children.find(isValidElement) as ReactElement<{
      onClick: () => void;
      "aria-label": string;
    }>;
    expect(button.props["aria-label"]).toContain(m.growth_moments_open({ date: "" }).trim());
    button.props.onClick();
    expect(navigate).toHaveBeenCalledWith({
      to: "/day/$date",
      params: { date: `${lastMonth}-12` },
    });
  });
});
