import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { SettingsPage } from "~/pages/settings/index.ts";
import { MonthView } from "~/pages/calendar/ui/month-view.tsx";
import { SyncProvider, useSync } from "~/shared/sync/index.ts";
import { openDeviceStore } from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf } from "./support/screen.ts";
import { monthWorld, VIEWER } from "./support/world.ts";

const shown = vi.hoisted(() => vi.fn());
vi.mock("~/shared/ui/toast.tsx", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  showToast: shown,
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  Link: ({ children }: { children: unknown }) => createElement("a", null, children as never),
  useCanGoBack: () => false,
  useRouter: () => ({ history: { back: () => {} }, navigate: async () => {} }),
  useRouterState: (options?: { select?: (state: unknown) => unknown }) =>
    options?.select?.({ location: { pathname: "/settings", href: "/settings" } }),
}));

beforeEach(() => {
  shown.mockClear();
});

describe("account.login.08: the menu of someone who is not an operator", () => {
  const menu = (operator: boolean) => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    try {
      return wordsOf(
        screenOf(
          // the menu is a screen of the shell: it signs out through what the shell's sync sends
          createElement(SyncProvider, {
            onChange: async () => {},
            onWrite: async () => {},
            children: createElement(SettingsPage),
          }),
          [{ key: ["whoami"], data: { ...VIEWER, operator } }],
        ),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  };

  test("account.login.08: the 초대 row is in the menu of an operator and in no one else's", () => {
    expect(menu(false)).not.toContain(m.auth_invites());
    expect(menu(true)).toContain(m.auth_invites());
    expect(menu(false)).toContain(m.settings_export());
  });
});

describe("account.sync.06: a device that cannot keep a write", () => {
  test("account.sync.06: the write is not taken, the reason is said, and nothing is sent", async () => {
    // the person's store is open (as it is for whoever is signed in); a test has no IndexedDB, so it cannot be written
    openDeviceStore(VIEWER.id);
    let answer: Promise<boolean> | undefined;
    function Press() {
      const sync = useSync();
      answer ??= sync.write("plan-items.create", {
        id: "itm_a",
        title: "입력",
        category: "todo",
        on: "2026-11-26",
        today: "2026-11-26",
      } as never);
      return null;
    }
    screenOf(
      createElement(SyncProvider, {
        onChange: async () => {},
        onWrite: async () => {},
        children: createElement(Press),
      }),
      [{ key: ["whoami"], data: VIEWER }],
    );
    // a test has no IndexedDB: the device's store cannot be written, as with a device whose storage is full
    expect(await answer).toBe(false);
    expect(shown).toHaveBeenCalledWith({ message: m.errors_device_full() });
  });
});

describe("account.sync.07: the plans of the other device cannot be read", () => {
  test("account.sync.07: the month says why and offers 다시 시도 instead of a month with nothing", () => {
    const month = monthOf(todayOf());
    const words = wordsOf(
      screenOf(
        createElement(MonthView, {
          month,
          openDay: undefined,
          onSelectDay: () => {},
          onAddToday: () => {},
        }),
        monthWorld(month, { failing: ["items", "occurrences"] }),
      ),
    );
    expect(words).toContain(m.calendar_load_title());
    expect(words).toContain(m.common_retry());
  });
});
