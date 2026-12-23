import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { CalendarPage } from "~/pages/calendar/ui/calendar-page.tsx";
import { formatMonthHead } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf } from "./support/screen.ts";

const seen = vi.hoisted(() => ({
  search: {} as Record<string, string>,
  months: [] as string[],
}));

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  useSearch: () => seen.search,
  useNavigate: () => () => {},
  useCanGoBack: () => false,
  useRouter: () => ({
    history: { back: () => {} },
    navigate: async () => {},
    subscribe: () => () => {},
  }),
  Link: ({ children }: { children: unknown }) => createElement("a", null, children as never),
}));
vi.mock("~/shared/sync/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSync: () => ({ write: async () => true, sendNow: () => {}, unsupported: false }),
}));
// the month is what the page hands the address to: it is looked at, not drawn
vi.mock("~/widgets/day-calendar/ui/month-view.tsx", () => ({
  MonthView: ({ month }: { month: string }) => {
    seen.months.push(month);
    return null;
  },
}));

// the text size is asked of the browser's style, which a server render does not have: the person's text is the usual one
vi.mock("~/entities/day-record/ui/photo-status/use-large-text.ts", () => ({
  useLargeText: () => false,
}));

const page = (search: Record<string, string>): string => {
  seen.search = search;
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  try {
    return screenOf(createElement(CalendarPage));
  } finally {
    vi.unstubAllGlobals();
  }
};

afterEach(() => {
  seen.search = {};
  seen.months = [];
});

describe("schedule.month.03: the page shows the month of the address", () => {
  test("schedule.month.03: the month in the address is the month drawn, and the head says its year and month", () => {
    const html = page({ m: "2026-10" });
    expect(seen.months).toContain("2026-10");
    expect(wordsOf(html)).toContain(formatMonthHead("2026-10"));
  });
});

describe("schedule.month.06: a day in the calendar's address", () => {
  test("schedule.month.06: an address day is not a page over the calendar: the month alone opens, and the day is the day tab's address", () => {
    const html = page({ m: "2026-10", d: "2026-10-12" });
    expect(seen.months).toContain("2026-10");
    expect(wordsOf(html)).toContain(formatMonthHead("2026-10"));
    // nothing of a day is drawn over the month
    expect(html).not.toContain("2026-10-12");
  });
});
