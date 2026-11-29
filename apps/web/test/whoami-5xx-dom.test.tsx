// @vitest-environment jsdom
/**
 * What the server's answer to "who is signed in" does to a closed app that opens again with what it read kept on the
 * device (the architecture audit's arch-14): a 503 or a 500 in its own envelope (the store being busy) is not an answer,
 * so the person the device last had signed in keeps their screen, as with no connection at all; the server's 401 and 403
 * are the end of the login, so the login screen opens, and not the calendar that was seen. The same rule without the
 * app is `viewer-fallback.test.ts`.
 */
import { delay, http } from "msw";
import { describe, expect, test } from "vite-plus/test";
import { failure } from "../mocks/envelope.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  forgetSentRequests,
  keptReadsAreOld,
  openApp,
  requestsSent,
  screen,
  serverUses,
  settle,
  useApp,
  waitFor,
  waitUntilSaved,
} from "./support/dom.tsx";
import { todayCell } from "./support/flows.tsx";

useApp();

/** The app was open on the calendar and closed with its reads kept, old; the server answers `who` as given; the app is opened again, and has asked. */
const reopenedWhenWhoamiSays = async (
  code: Parameters<typeof failure>[0]["code"],
  lateMs = 0,
): Promise<void> => {
  await openApp("/calendar");
  await todayCell();
  await waitUntilSaved("2026-");
  window.dispatchEvent(new Event("pagehide"));
  await keptReadsAreOld();
  serverUses(
    http.get("*/v1/whoami", async () => {
      await delay(lateMs);
      return failure({ code, message: "later" });
    }),
  );
  forgetSentRequests();
  await openApp("/calendar");
  // the kept answer is old, so the server is asked who it is, whatever the screen shows meanwhile
  await waitFor(() => expect(requestsSent()).toContain("GET /v1/whoami"), { timeout: 5000 });
};

describe("app.offline.42: a server that cannot answer who is signed in does not send the person to the login", () => {
  test.each(["STORE_UNAVAILABLE", "STORE_FAILED"] as const)(
    "app.offline.42: %s keeps the last person's calendar",
    async (code) => {
      await reopenedWhenWhoamiSays(code);
      await settle(800);
      expect(await todayCell()).toBeTruthy();
      expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
    },
  );

  test.each(["AUTH_EXPIRED", "AUTH_REQUIRED"] as const)(
    "app.offline.42: %s ends the login: the login screen opens, not the calendar that was seen",
    async (code) => {
      await reopenedWhenWhoamiSays(code);
      expect(
        await screen.findByRole("button", { name: m.auth_google() }, { timeout: 5000 }),
      ).toBeTruthy();
      expect(screen.queryByRole("group", { name: /캘린더$/ })).toBeNull();
      expect(window.location.pathname).toBe("/login");
    },
  );

  test("app.offline.42: the end of the login that comes late (the calendar has settled on its month by then) still opens the login screen", async () => {
    await reopenedWhenWhoamiSays("AUTH_EXPIRED", 1500);
    expect(
      await screen.findByRole("button", { name: m.auth_google() }, { timeout: 8000 }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe("/login");
  });

  test("app.offline.42: MEMBER_DENIED (the invite was withdrawn) opens the screen that says so, not the calendar that was seen", async () => {
    await reopenedWhenWhoamiSays("MEMBER_DENIED");
    await waitFor(() => expect(window.location.pathname).toBe("/login/revoked"), { timeout: 5000 });
    expect(screen.queryByRole("group", { name: /캘린더$/ })).toBeNull();
  });
});
