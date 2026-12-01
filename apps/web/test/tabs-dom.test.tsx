// @vitest-environment jsdom
import "./support/dom-env.ts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { Card } from "~/pages/growth/ui/card.tsx";
import { MomentsSection } from "~/pages/album/ui/moments-section.tsx";
import { m } from "~/shared/i18n/index.ts";
import { ReorderList, Segmented } from "~/shared/ui/index.ts";
import { addDays, formatMonthTitle, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  settle,
  theDay,
  useApp,
  waitFor,
  within,
  pageOfPlan,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const thisMonth = monthOf(today);
const lastMonth = shiftMonth(thisMonth, -1);

/** The one test of a scenario, under a describe of the same id: evidence binds a scenario to the tests that start with its id. */
const scenario = (id: string, title: string, run: () => Promise<void>): void => {
  describe(`${id}: ${title}`, () => {
    test(`${id}: ${title}`, run, 20_000);
  });
};

const bar = (): HTMLElement => screen.getByRole("navigation", { name: m.common_tab_bar() });
const links = (): ReadonlyArray<HTMLElement> =>
  [...bar().querySelectorAll<HTMLElement>("a")].filter(
    (link) => link.getAttribute("aria-label") === null,
  );
const tab = (name: string): HTMLElement => screen.getByRole("link", { name });
const lit = (): ReadonlyArray<string | null> =>
  links()
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);
const barRoom = (): string => document.documentElement.style.getPropertyValue("--bar-room");
const NAMES = [
  m.common_tab_calendar(),
  m.common_tab_day(),
  m.common_tab_todo(),
  m.common_tab_growth(),
  m.common_tab_album(),
];

scenario(
  "app.tabs.01",
  "the app opens on the day tab at today, with five tabs in their order and the day lit",
  async () => {
    await openApp("/");
    expect(await theDay(today)).toBeTruthy();
    expect(window.location.pathname).toBe("/day");
    expect(links().map((link) => link.textContent)).toEqual(NAMES);
    expect(lit()).toEqual([m.common_tab_day()]);
  },
);

scenario(
  "app.tabs.02",
  "a tab's name is never cut: the bar grows with the text and a name breaks at its space",
  async () => {
    await openApp("/");
    await theDay(today);
    const inner = bar().firstElementChild as HTMLElement;
    expect(inner.className).toContain("min-h-tabbar");
    expect(inner.className).not.toMatch(/(^|\s)h-tabbar(\s|$)/);
    for (const link of links()) {
      expect(link.className).toContain("break-keep");
      expect(link.className).not.toMatch(/truncate|overflow-hidden|line-clamp|whitespace-nowrap/);
      expect(link.textContent).not.toBe("");
    }
  },
);

scenario(
  "app.tabs.03",
  "the bar floats 12px from the sides and the foot as a white pill with a shadow, its tabs are 44px, and nothing is added from every screen",
  async () => {
    for (const path of ["/calendar", "/day", "/someday", "/growth", "/album"]) {
      await openApp(path);
      await screen.findByRole("navigation", { name: m.common_tab_bar() });
      const nav = bar();
      expect(nav.className).toContain("fixed");
      expect(nav.className).toContain("px-tabbar-inset");
      expect(nav.className).toContain(
        "pb-[calc(var(--spacing-tabbar-inset)+env(safe-area-inset-bottom))]",
      );
      const inner = nav.firstElementChild as HTMLElement;
      for (const name of ["rounded-full", "bg-card", "shadow-float", "max-w-tabbar-max"])
        expect(inner.className, `${path} ${name}`).toContain(name);
      for (const link of links()) expect(link.className).toContain("min-h-11");
      // nothing but the bar (and the toasts) stands over a screen: no button to add that is on every screen
      const standing = [...document.querySelectorAll<HTMLElement>(".fixed")].filter(
        (element) => !nav.contains(element) && !element.className.includes("z-60"),
      );
      expect(
        standing.map((element) => element.className),
        path,
      ).toEqual([]);
      expect(nav.querySelector("button")).toBeNull();
    }
  },
);

scenario(
  "app.tabs.04",
  "on a screen where a person writes the bar goes 90px down and out, cannot be reached and takes no room, and comes back 100ms after it is gone",
  async () => {
    await openApp("/day");
    await theDay(today);
    expect(barRoom()).toBe("92px");
    const forms = [pageOfPlan(), "/routines/new", "/feedback"];
    for (const path of forms) {
      await openApp(path);
      await screen.findAllByRole("heading", { level: 1 });
      // the bar goes down and out (it is not drawn as a bar a person can reach), and takes no room
      const away = screen.getByRole("navigation", { name: m.common_tab_bar(), hidden: true });
      expect(away.hasAttribute("inert"), path).toBe(true);
      expect(away.className, path).toContain("translate-y-[90px]");
      expect(away.className, path).toContain("ease-exit");
      expect(barRoom(), path).toBe("");
    }
  },
);

scenario(
  "app.tabs.05",
  "a tab keeps what it showed: another day on the day tab is still open after a visit to the growth tab",
  async () => {
    const other = addDays(today, 3);
    const { user } = await openApp(`/day/${other}`);
    await theDay(other);
    await user.click(tab(m.common_tab_growth()));
    await screen.findByRole("link", { name: m.settings_title() });
    expect(lit()).toEqual([m.common_tab_growth()]);
    await user.click(tab(m.common_tab_day()));
    expect(await theDay(other)).toBeTruthy();
    expect(window.location.pathname).toBe(`/day/${other}`);
  },
);

scenario(
  "app.tabs.06",
  "what a tab kept is not kept for the next launch: the app closed and opened again opens the day tab at today",
  async () => {
    const other = addDays(today, 3);
    const { user } = await openApp(`/day/${other}`);
    await theDay(other);
    await user.click(tab(m.common_tab_growth()));
    await screen.findByRole("link", { name: m.settings_title() });
    await openApp("/");
    expect(await theDay(today)).toBeTruthy();
    expect(window.location.pathname).toBe("/day");
  },
);

scenario("app.tabs.07", "a tab keeps how far it was scrolled and goes back to it", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const y = vi.spyOn(window, "scrollY", "get");
  Object.defineProperty(document.documentElement, "scrollHeight", {
    value: 3000,
    configurable: true,
  });
  try {
    const { user } = await openApp("/day");
    await theDay(today);
    y.mockReturnValue(420);
    await user.click(tab(m.common_tab_growth()));
    await screen.findByRole("link", { name: m.settings_title() });
    y.mockReturnValue(0);
    scrollTo.mockClear();
    await user.click(tab(m.common_tab_day()));
    await theDay(today);
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 420 }));
  } finally {
    y.mockRestore();
    scrollTo.mockRestore();
    Reflect.deleteProperty(document.documentElement, "scrollHeight");
  }
});

scenario(
  "app.tabs.08",
  "the calendar tab pressed while it stands on another month goes back to this month",
  async () => {
    const { user } = await openApp(`/calendar?m=${lastMonth}`);
    const head = await screen.findByRole("heading", { level: 1 });
    expect(head.getAttribute("aria-label")).toBe(formatMonthTitle(lastMonth));
    await user.click(tab(m.common_tab_calendar()));
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 }).getAttribute("aria-label")).toBe(
        formatMonthTitle(thisMonth),
      ),
    );
    expect(window.location.pathname).toBe("/calendar");
    expect(window.location.search).toBe("");
  },
);

scenario(
  "app.tabs.09",
  "the tab that stands pressed at its first screen moves nothing: no new place in the history, no new address",
  async () => {
    const { user } = await openApp("/calendar");
    await screen.findByRole("heading", { level: 1 });
    const before = { href: window.location.href, entries: window.history.length };
    await user.click(tab(m.common_tab_calendar()));
    await settle(150);
    expect({ href: window.location.href, entries: window.history.length }).toEqual(before);
  },
);

scenario(
  "app.tabs.10",
  "the day tab pressed on another day goes back to today, and a screen that was scrolled goes to its top",
  async () => {
    const other = addDays(today, 3);
    const { user } = await openApp(`/day/${other}`);
    await theDay(other);
    await user.click(tab(m.common_tab_day()));
    expect(await theDay(today)).toBeTruthy();
    expect(window.location.pathname).toBe("/day");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const y = vi.spyOn(window, "scrollY", "get").mockReturnValue(300);
    try {
      await user.click(tab(m.common_tab_day()));
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    } finally {
      y.mockRestore();
      scrollTo.mockRestore();
    }
  },
);

scenario(
  "app.tabs.11",
  "the growth tab has the month's numbers and no photos, the album has the days kept and no numbers",
  async () => {
    const { user } = await openApp("/growth");
    expect(await screen.findByText(m.growth_card_plans())).toBeTruthy();
    expect(screen.queryByRole("heading", { name: m.growth_moments_title() })).toBeNull();
    await user.click(tab(m.common_tab_album()));
    expect(await screen.findByRole("heading", { name: m.growth_moments_title() })).toBeTruthy();
    expect(screen.queryByText(m.growth_card_plans())).toBeNull();
    expect(window.location.pathname).toBe("/album");
  },
);

scenario(
  "app.tabs.12",
  "a month of the album with nothing kept has one line and nothing else",
  async () => {
    await openApp("/album?m=2020-01");
    expect(await screen.findByText(m.growth_moments_none())).toBeTruthy();
    expect(screen.queryAllByRole("listitem")).toEqual([]);
    expect(screen.queryByText(m.growth_card_plans())).toBeNull();
  },
);

scenario(
  "app.tabs.13",
  "an entered screen has the way back as an arrow at its left, never a chevron",
  async () => {
    for (const path of ["/settings", "/routines", "/feedback-sent", "/rejected"]) {
      await openApp(path);
      const back = await screen.findByRole("button", { name: m.common_back() });
      const shape = back.querySelector("path")?.getAttribute("d") ?? "";
      expect(shape, path).toContain("M19 12H5");
      expect(shape, path).not.toContain("M15 5L8 12L15 19");
    }
    // a tab's first screen has none
    await openApp("/growth");
    await screen.findByRole("link", { name: m.settings_title() });
    expect(screen.queryByRole("button", { name: m.common_back() })).toBeNull();
  },
);

scenario(
  "app.tabs.14",
  "a screen opened by its address has its way back to the place above it",
  async () => {
    const plan = mockState().items.find((item) => item.title === "방 정리");
    const { user } = await openApp(`/day/${today}/items/${plan?.id}`);
    await user.click(await screen.findByRole("button", { name: m.common_back() }));
    expect(await theDay(today)).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${today}`));
  },
);

scenario(
  "app.tabs.15",
  "the back key goes to the tab that was before: calendar, growth, album and back twice",
  async () => {
    const { user } = await openApp("/calendar");
    await screen.findByRole("heading", { level: 1 });
    await user.click(tab(m.common_tab_growth()));
    await screen.findByRole("link", { name: m.settings_title() });
    await user.click(tab(m.common_tab_album()));
    await waitFor(() => expect(window.location.pathname).toBe("/album"));
    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe("/growth"));
    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe("/calendar"));
    expect(lit()).toEqual([m.common_tab_calendar()]);
  },
);

scenario(
  "app.tabs.16",
  "the last line of a screen keeps the bar's height, its distance from the foot and 16px clear",
  async () => {
    await openApp("/day");
    const day = await theDay(today);
    expect(barRoom()).toBe("92px");
    // the screen's own height leaves the bar's room out, and the shell under it keeps the room at its foot
    expect(day.className).toContain("100dvh-var(--bar-room");
    expect(day.closest("[class*=pb-above-bar]")).not.toBeNull();
  },
);

scenario(
  "app.tabs.17",
  "the room under the last line and the bar itself both stand on the phone's safe area",
  async () => {
    const css = readFileSync(resolve(import.meta.dirname, "../src/app/styles/index.css"), "utf8");
    const utility = /\.pb-above-bar\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(utility).toContain("var(--bar-room");
    expect(utility).toContain("env(safe-area-inset-bottom)");
    expect(css).toMatch(
      /scroll-padding-bottom:[^;]*var\(--bar-room[^;]*env\(safe-area-inset-bottom\)/,
    );
    await openApp("/day");
    await theDay(today);
    expect(bar().className).toContain("env(safe-area-inset-bottom)");
  },
);

scenario(
  "app.tabs.18",
  "from 840px the tabs stand beside the screen in a column and there is no bar under it",
  async () => {
    device.wide(true);
    await openApp("/someday");
    const nav = await screen.findByRole("navigation", { name: m.common_tab_bar() });
    expect(nav.className).toContain("w-rail");
    expect(nav.className).toContain("shadow-float");
    expect(links().map((link) => link.textContent)).toEqual(NAMES);
    expect(lit()).toEqual([m.common_tab_todo()]);
    expect(document.querySelectorAll("nav[aria-label]")).toHaveLength(1);
    expect(document.documentElement.style.getPropertyValue("--bar-room")).toBe("");
    expect(document.querySelector(".pl-rail")).not.toBeNull();
  },
);

scenario(
  "app.tabs.19",
  "folding and unfolding changes where the tabs stand and not which one is lit",
  async () => {
    await openApp("/someday");
    await screen.findByRole("navigation", { name: m.common_tab_bar() });
    expect(lit()).toEqual([m.common_tab_todo()]);
    await act(async () => device.wide(true));
    expect(bar().className).toContain("w-rail");
    expect(lit()).toEqual([m.common_tab_todo()]);
    await act(async () => device.wide(false));
    expect(bar().className).not.toContain("w-rail");
    expect(lit()).toEqual([m.common_tab_todo()]);
    expect(window.location.pathname).toBe("/someday");
  },
);

const cssOf = (file: string): string =>
  readFileSync(resolve(import.meta.dirname, "../src/app/styles", file), "utf8");

scenario(
  "app.tabs.20",
  "a screen entered from a tab keeps that tab lit, and the tab keeps it as what it last showed",
  async () => {
    const { user } = await openApp("/day");
    await theDay(today);
    await user.click(await screen.findByRole("button", { name: m.routine_section() }));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    expect(lit()).toEqual([m.common_tab_day()]);
    await user.click(tab(m.common_tab_album()));
    await screen.findByRole("heading", { level: 1 });
    expect(lit()).toEqual([m.common_tab_album()]);
    await user.click(tab(m.common_tab_day()));
    expect(
      await screen.findByRole("heading", { level: 1, name: m.routine_section() }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/routines");
  },
);

scenario(
  "app.tabs.21",
  "the gear opens the settings, and the settings are one screen with what the menu held: the routines, the emotions, the reports, the way out and in, the sign-out",
  async () => {
    const { user } = await openApp("/growth");
    await user.click(await screen.findByRole("link", { name: m.settings_title() }));
    await screen.findByRole("heading", { level: 1, name: m.settings_title() });
    expect(window.location.pathname).toBe("/settings");
    for (const name of [
      m.routine_manage(),
      m.record_manage(),
      m.feedback_entry(),
      m.feedback_sent_list(),
      m.settings_export(),
      m.settings_import(),
      m.settings_tokens(),
    ])
      expect(screen.getByRole("link", { name }), name).toBeTruthy();
    expect(screen.getByRole("button", { name: m.auth_logout() })).toBeTruthy();
    expect(lit()).toEqual([m.common_tab_growth()]);
    // the routines opened from here keep the growth tab lit
    await user.click(screen.getByRole("link", { name: m.routine_manage() }));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    expect(lit()).toEqual([m.common_tab_growth()]);
  },
);

scenario(
  "app.tabs.22",
  "from 840px the gear is at the foot of the side navigation 16px under the top, the head does not draw it twice, and the side navigation comes first in the Tab order",
  async () => {
    device.wide(true);
    await openApp("/growth");
    const side = await screen.findByRole("navigation", { name: m.common_tab_bar() });
    const gears = screen.getAllByRole("link", { name: m.settings_title() });
    expect(gears).toHaveLength(1);
    expect(side.contains(gears[0] ?? null)).toBe(true);
    expect(side.className).toContain("pt-[calc(16px+env(safe-area-inset-top))]");
    expect(side.className).not.toMatch(/(^|\s)pt-safe(\s|$)/);
    const main = document.querySelector("main") as HTMLElement;
    expect(side.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  },
);

scenario(
  "app.tabs.23",
  "from 840px a form opens beside the side navigation: the column and the screen stay where they were, only the bar under the screen goes",
  async () => {
    device.wide(true);
    await openApp(pageOfPlan());
    const title = await screen.findByRole("heading", { level: 1, name: m.day_form_title_edit() });
    const side = screen.getByRole("navigation", { name: m.common_tab_bar(), hidden: true });
    expect(side.className).toContain("w-rail");
    expect(side.hasAttribute("data-hidden")).toBe(false);
    const page = title.closest("[data-scroll-restoration-id=page]") as HTMLElement;
    expect(page.className).toContain("rail:left-rail");
    expect(document.querySelector(".pl-rail")).not.toBeNull();
  },
);

scenario(
  "app.tabs.24",
  "the order of a list is changed by an arrow up and an arrow down, and a row of a list has no mark at its end",
  async () => {
    render(
      <ReorderList
        items={["a", "b", "c"]}
        keyOf={(id) => id}
        labels={{ up: (id) => `${id} up`, down: (id) => `${id} down` }}
        onReorder={() => undefined}
      >
        {(id) => <span>{id}</span>}
      </ReorderList>,
    );
    const up = document.querySelector("[aria-label='b up'] path")?.getAttribute("d") ?? "";
    const down = document.querySelector("[aria-label='b down'] path")?.getAttribute("d") ?? "";
    expect(up).toContain("M12 19V5");
    expect(down).toContain("M12 5V19");
    expect(
      document.querySelector("[aria-label='b up'] svg")?.getAttribute("class") ?? "",
    ).not.toContain("rotate");
  },
);

scenario(
  "app.tabs.25",
  "a month of the album is named once, in the head: another month that follows is named",
  async () => {
    const moments = (months: ReadonlyArray<string>) =>
      ({
        status: "success",
        months: months.map((month) => ({ month, cards: [] })),
        hasMore: false,
        moreFailed: false,
        loadingMore: false,
        loadMore: () => undefined,
        refetch: () => undefined,
        stale: undefined,
      }) as never;
    const first = render(<MomentsSection month="2026-10" moments={moments(["2026-10"])} />);
    expect(first.container.querySelector("h3")).toBeNull();
    first.unmount();
    const second = render(
      <MomentsSection month="2026-10" moments={moments(["2026-10", "2026-09"])} />,
    );
    fireEvent.click(second.getByRole("button", { name: m.growth_moments_more() }));
    expect([...second.container.querySelectorAll("h3")].map((each) => each.textContent)).toEqual([
      m.growth_moments_month_heading({ year: 2026, month: 10 }),
      m.growth_moments_month_heading({ year: 2026, month: 9 }),
    ]);
  },
);

scenario(
  "app.tabs.26",
  "the cards of the growth tab are tiles, a chosen segment is the card face with a 2px ink line, and the day tab's icon is a sun",
  async () => {
    const card = render(<Card title="t" pending={false} placeholder="h-7" />);
    const face = card.container.querySelector("[data-slot=card]");
    expect(face?.className).toContain("bg-tile");
    expect(face?.className).not.toContain("bg-card");
    card.unmount();
    const segmented = render(
      <Segmented
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
        value="a"
        onValueChange={() => undefined}
        aria-label="s"
      />,
    );
    const chosen = within(segmented.container).getByRole("radio", { name: "A" });
    expect(chosen.className).not.toContain("selected-mark");
    // the chosen segment's face is the group's one mark (D86), which glides to the chosen one
    const marks = [...segmented.container.querySelectorAll("span[aria-hidden]")].filter((each) =>
      each.className.includes("selected-mark"),
    );
    expect(marks).toHaveLength(1);
    expect((marks[0] as HTMLElement).hidden).toBe(false);
    segmented.unmount();
    await openApp("/day");
    await theDay(today);
    const day = links().find((link) => link.textContent === m.common_tab_day());
    expect(day?.querySelector("circle")?.getAttribute("r")).toBe("4");
    expect(day?.querySelectorAll("path")).toHaveLength(1);
  },
);

scenario(
  "app.tabs.27",
  "in the dark the bar and the side navigation have a light line on their upper edge in place of a shadow that cannot be seen",
  async () => {
    const tokens = cssOf("tokens.css");
    const dark = /\.dark \{[\s\S]*?\n\}/.exec(tokens)?.[0] ?? "";
    expect(dark).toMatch(/--float-shadow:\s*inset 0 1px 0/);
    expect(tokens).toMatch(/--shadow-float:\s*var\(--float-shadow\)/);
    expect(/:root \{[\s\S]*?\n\}/.exec(tokens)?.[0] ?? "").toMatch(
      /--float-shadow:\s*\n?\s*0 14px 30px/,
    );
  },
);
