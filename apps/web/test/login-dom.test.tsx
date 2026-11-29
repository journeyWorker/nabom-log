// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { save } from "../mocks/store.ts";
import {
  forgetSentRequests,
  keptReadsAreOld,
  mockState,
  openApp,
  requestsSent,
  screen,
  serverIs,
  settle,
  useApp,
  waitFor,
  waitUntilSaved,
} from "./support/dom.tsx";
import { theDay } from "./support/dom.tsx";
import { todayCell } from "./support/flows.tsx";

useApp();

const SIGN_IN = "POST /api/auth/sign-in/social";

describe("account.login.09: Google sends the person back and the account is not invited", () => {
  test("account.login.09: the login screen says why and offers another account, and no calendar opens", async () => {
    serverIs({ scenario: "signed-out" });
    // the address Google's return lands on when the invite check refused the account
    const { user } = await openApp("/login/denied");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(m.auth_denied_title());
    expect(alert.textContent).toContain(m.auth_denied_detail());
    // the way on is another account, not the same sign-in again
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
    expect(screen.queryByRole("group", { name: /캘린더$/ })).toBeNull();
    forgetSentRequests();
    await user.click(screen.getByRole("button", { name: m.auth_denied_action() }));
    await waitFor(() => expect(requestsSent()).toContain(SIGN_IN));
    // nothing of anyone's calendar was opened by this
    expect(screen.queryByRole("group", { name: /캘린더$/ })).toBeNull();
  });
});

describe("account.login.10: the app closed and opened again", () => {
  test("account.login.10: a signed-in person's next open is the day, with no login screen and no sign-in sent", async () => {
    await openApp("/");
    await theDay();
    forgetSentRequests();
    await openApp("/");
    await theDay();
    await settle();
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
    expect(requestsSent()).not.toContain(SIGN_IN);
    expect(window.location.pathname).toBe("/day");
  });
});

describe("account.login.11: the login did not stay", () => {
  test("account.login.11: when the server no longer knows the person, the next open is the login screen and not the calendar that was seen", async () => {
    await openApp("/calendar");
    await todayCell();
    // the app is closed with what it read kept on the device, and opened again some time later (a read is fresh for 30
    // seconds, and a test that opens twice in a moment would not ask the server at all: whether the copy was saved yet
    // is the clock's, so the test says it was, and old)
    await waitUntilSaved("2026-");
    window.dispatchEvent(new Event("pagehide"));
    await keptReadsAreOld();
    // the cookie is gone: the server says nobody is signed in
    mockState().session = "none";
    save();
    await openApp("/calendar");
    // the calendar draws from the kept reads while the server is asked who it is: the login comes when it has answered, however long a loaded machine takes (a late answer is `whoami-5xx-dom.test.tsx`)
    expect(
      await screen.findByRole("button", { name: m.auth_google() }, { timeout: 8000 }),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: /캘린더$/ })).toBeNull();
    expect(window.location.pathname).toBe("/login");
  });
});
