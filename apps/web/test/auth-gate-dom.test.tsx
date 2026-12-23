// @vitest-environment jsdom
import { http } from "msw";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  lastOpenedDaysAgo,
  openApp,
  screen,
  serverDoes,
  serverIs,
  serverUses,
  settle,
  waitUntilSaved,
  useApp,
  waitFor,
} from "./support/dom.tsx";
import { SEED_OWNER } from "./support/device-store.ts";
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

  test("a first visit stays on the bare paper until the screen comes, though the device comes to know the person while it waits", async () => {
    // nobody is known to the device, and the server's answer to who it is is held
    const answer = Promise.withResolvers<void>();
    serverUses(
      http.get("*/v1/whoami", async () => {
        await answer.promise;
        return undefined;
      }),
    );
    await openApp("/settings", { frame: true });
    await settle(100);
    expect(screen.queryByRole("heading")).toBeNull();
    // meanwhile the device comes to know the person (the mark the answer puts as it is taken in), and the router's state moves while it still waits (as it does while it loads the screen's code): the paper is drawn again
    localStorage.setItem(
      "nabom.lastViewer",
      JSON.stringify({ id: SEED_OWNER, name: "사용자 A", operator: false }),
    );
    // dynamic on purpose, as `openApp`'s are: this launch's router
    const { router } = await import("~/app/router.tsx");
    void router.invalidate();
    await settle(300);
    // the paper stays bare: no frame of the settings comes up in the middle of the wait
    expect(screen.queryByRole("navigation", TAB_BAR)).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    answer.resolve();
    expect(await screen.findByRole("heading", { name: m.settings_title() })).toBeTruthy();
    expect(screen.getByRole("navigation", TAB_BAR)).toBeTruthy();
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
