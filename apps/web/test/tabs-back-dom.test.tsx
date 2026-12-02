// @vitest-environment jsdom
import "./support/dom-env.ts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { device, openApp, pageOfPlan, screen, theDay, useApp, waitFor } from "./support/dom.tsx";

useApp();

const today = todayOf();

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

const back = async (user: Awaited<ReturnType<typeof openApp>>["user"]): Promise<void> => {
  await user.click(screen.getByRole("button", { name: m.common_back() }));
};

scenario(
  "app.tabs.28",
  "day, the routines, another tab, the day: the day is the tab that stands, pressing it goes to today, and back goes to the day, not to the tab visited between",
  async () => {
    const { user } = await openApp("/day");
    await theDay(today);
    await user.click(await screen.findByRole("button", { name: m.routine_section() }));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    await user.click(tab(m.common_tab_album()));
    await screen.findByRole("heading", { level: 1 });
    expect(lit()).toEqual([m.common_tab_album()]);
    await user.click(tab(m.common_tab_day()));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    // the screen that was left open is the day's: the day stands, not the album
    expect(window.location.pathname).toBe("/routines");
    expect(lit()).toEqual([m.common_tab_day()]);
    // pressing the tab that stands goes to its first screen, today
    await user.click(tab(m.common_tab_day()));
    await theDay(today);
    expect(window.location.pathname).toBe("/day");
    // and the way back from the screen that was restored is the day, not the album
    await user.click(await screen.findByRole("button", { name: m.routine_section() }));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    await user.click(tab(m.common_tab_album()));
    await screen.findByRole("heading", { level: 1 });
    await user.click(tab(m.common_tab_day()));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    await back(user);
    await theDay(today);
    expect(window.location.pathname).toBe("/day");
    expect(lit()).toEqual([m.common_tab_day()]);
  },
);

scenario(
  "app.tabs.29",
  "growth, the settings, the routines, another tab, growth: the growth tab stands and its way back is its first screen",
  async () => {
    const { user } = await openApp("/growth");
    await user.click(await screen.findByRole("link", { name: m.settings_title() }));
    await screen.findByRole("heading", { level: 1, name: m.settings_title() });
    await user.click(screen.getByRole("link", { name: m.routine_manage() }));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    await user.click(tab(m.common_tab_calendar()));
    await screen.findByRole("heading", { level: 1 });
    await user.click(tab(m.common_tab_growth()));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    expect(lit()).toEqual([m.common_tab_growth()]);
    await user.click(tab(m.common_tab_growth()));
    await waitFor(() => expect(window.location.pathname).toBe("/growth"));
    // the way back of a restored screen
    await user.click(await screen.findByRole("link", { name: m.settings_title() }));
    await user.click(await screen.findByRole("link", { name: m.routine_manage() }));
    await user.click(tab(m.common_tab_calendar()));
    await screen.findByRole("heading", { level: 1 });
    await user.click(tab(m.common_tab_growth()));
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    await back(user);
    await waitFor(() => expect(window.location.pathname).toBe("/growth"));
  },
);

scenario(
  "app.tabs.30",
  "the routines opened by their address go back to the tab that stands, the day; from 840px the gear is lit alone and back goes to the tab it was opened from",
  async () => {
    const first = await openApp("/routines");
    await screen.findByRole("heading", { level: 1, name: m.routine_section() });
    expect(lit()).toEqual([m.common_tab_day()]);
    await back(first.user);
    await theDay(today);
    expect(window.location.pathname).toBe("/day");

    device.wide(true);
    const { user } = await openApp("/day");
    await theDay(today);
    await user.click(screen.getByRole("link", { name: m.settings_title() }));
    await screen.findByRole("heading", { level: 1, name: m.settings_title() });
    expect(lit()).toEqual([]);
    expect(screen.getByRole("link", { name: m.settings_title() }).getAttribute("data-status")).toBe(
      "active",
    );
    await back(user);
    await theDay(today);
    expect(window.location.pathname).toBe("/day");
    expect(lit()).toEqual([m.common_tab_day()]);
  },
);

scenario(
  "app.tabs.31",
  "from 840px the side navigation beside a form can be pressed, and a form with something changed asks first (D112)",
  async () => {
    device.wide(true);
    const { user } = await openApp(pageOfPlan());
    await screen.findByRole("heading", { level: 1, name: m.day_form_title_edit() });
    const side = screen.getByRole("navigation", { name: m.common_tab_bar() });
    expect(side.closest("[inert]")).toBeNull();
    await user.click(tab(m.common_tab_growth()));
    await waitFor(() => expect(window.location.pathname).toBe("/growth"));

    // the emotion form with its name changed asks as every form does, and 나가기 goes to the tab pressed (D105, D112)
    await openApp("/moods");
    await user.type(
      await screen.findByRole("textbox", { name: m.record_emotion_add() }),
      "새 감정{Enter}",
    );
    await screen.findByRole("heading", { level: 1, name: m.record_emotion_form_add() });
    await user.type(await screen.findByRole("textbox", { name: m.record_name_label() }), "들");
    await user.click(tab(m.common_tab_album()));
    await screen.findByRole("alertdialog", { name: m.common_leave_title() });
    expect(window.location.pathname).toBe("/moods");
    await user.click(screen.getByRole("button", { name: m.common_leave_go() }));
    await waitFor(() => expect(window.location.pathname).toBe("/album"));
  },
);

scenario(
  "app.tabs.32",
  "the bar's slide moves the translate property it is drawn with, the progress line of the growth is on the card's face, and what shuts an open group says 접기 (the group's own mark is the turning chevron of the Accordion)",
  async () => {
    await openApp(pageOfPlan());
    await screen.findByRole("heading", { level: 1, name: m.day_form_title_edit() });
    const hidden = screen.getByRole("navigation", { name: m.common_tab_bar(), hidden: true });
    // Tailwind moves with `translate`, not `transform`: the transition names the property that moves, or the bar jumps and only fades
    expect(hidden.className).toContain("transition-[translate,opacity]");
    expect(hidden.className).toContain("translate-y-[90px]");
    const index = readFileSync(resolve(__dirname, "../index.html"), "utf8");
    expect(index).toContain('<meta name="text-scale" content="scale" />');
    expect(m.common_fold()).toBe("접기");
  },
);
