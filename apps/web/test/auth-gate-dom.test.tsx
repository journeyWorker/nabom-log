// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  lastOpenedDaysAgo,
  openApp,
  screen,
  serverDoes,
  serverIs,
  settle,
  waitUntilSaved,
  useApp,
  waitFor,
} from "./support/dom.tsx";
import { todayCell } from "./support/flows.tsx";

useApp();

const TAB_BAR = { name: m.common_tab_bar() };
/** The mark a spinner of the app leaves in the page (the shadcn one). */
const spinner = (): Element | null => document.querySelector('[data-slot="spinner"]');

describe("the screen's frame before the app knows who is there", () => {
  test("a first visit draws nothing of the calendar while the server answers: no head, no grid, no tabs", async () => {
    // nobody is signed in and the server is slow to say so
    serverIs({
      scenario: "slow",
      seed: (state) => {
        state.session = "none";
      },
    });
    await openApp("/calendar", { frame: true });
    await settle(300);
    expect(screen.queryByRole("navigation", TAB_BAR)).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("group", { name: /캘린더$/ })).toBeNull();
    expect(screen.queryByRole("main")).toBeNull();
    // the server's answer is the login screen, and the frame was never on the paper before it
    expect(
      await screen.findByRole("button", { name: m.auth_google() }, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.queryByRole("navigation", TAB_BAR)).toBeNull();
  });

  test("a first visit that takes long shows one spinner with no name, and still no frame", async () => {
    serverIs({
      scenario: "slow",
      seed: (state) => {
        state.session = "none";
      },
    });
    await openApp("/routines", { frame: true });
    await settle(300);
    expect(spinner()).toBeNull();
    await waitFor(() => expect(spinner()).not.toBeNull(), { timeout: 1400 });
    const mark = spinner();
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(mark?.getAttribute("aria-label")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("navigation", TAB_BAR)).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    await screen.findByRole("button", { name: m.auth_google() }, { timeout: 4000 });
  });

  test("a device that knows who was signed in draws that person's frame at once while the server answers", async () => {
    await openApp("/calendar");
    await todayCell();
    // 31 days without opening: the reads are let go, the mark of who was signed in is kept
    await waitUntilSaved("whoami");
    await lastOpenedDaysAgo(31);
    serverDoes("slow");
    await openApp("/calendar", { frame: true });
    expect(await screen.findByRole("navigation", TAB_BAR)).toBeTruthy();
    expect(screen.getByRole("heading", { name: /\d{4}년 \d{1,2}월/ })).toBeTruthy();
    expect(spinner()).toBeNull();
    // and the answer fills it
    expect(
      await screen.findByRole(
        "button",
        { name: new RegExp(`^${m.calendar_cell_today()}, `) },
        {
          timeout: 4000,
        },
      ),
    ).toBeTruthy();
  });
});
