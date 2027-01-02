// @vitest-environment jsdom
/** The device whose login was ended from another one (#145): what goes from it, what it says, and what it keeps. */
import { act } from "@testing-library/react";
import { delay, http } from "msw";
import { describe, expect, test, vi } from "vite-plus/test";
import { failure } from "../mocks/envelope.ts";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  serverBackToMock,
  serverUses,
  settle,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
  waitUntilSaved,
} from "./support/dom.tsx";
import { cacheStorageHolding, deviceOf, rowsInTable } from "./support/device-store.ts";
import { addPlan, openToday, seenThenCutOff, todayCell } from "./support/flows.tsx";
import { attachRow, onServer, putFiles, takeFiles } from "./support/photo-line.ts";

useApp();

const PHOTO_FILE = "/v1/photos/pho_0193a000-0000-7000-8000-000000000001/thumbnail";
const TITLE = "방 정리";

/** The server's answer to every request of a login that was ended. */
const loginIsEnded = (): void =>
  serverUses(
    http.all("*/v1/*", () => failure({ code: "AUTH_EXPIRED", message: "the login ended" })),
  );

const atLogin = (): Promise<HTMLElement> => screen.findByRole("button", { name: m.auth_google() });

/**
 * The end of a login as a phone on a slow line hears it: every read is refused, the first at once and the others one
 * after another. `sentByThen` is what had left when the first refusal was answered.
 */
const loginEndsOneAnswerAfterAnother = (): { sentByThen: () => number } => {
  let asked = 0;
  let sent: number | undefined;
  serverUses(
    http.all("*/v1/*", async () => {
      asked += 1;
      const turn = asked;
      // a real wait: the answers have to reach the app apart from each other, as they do over a network
      await delay(turn * 25);
      sent ??= requestsSent().length;
      return failure({ code: "AUTH_EXPIRED", message: "the login ended" });
    }),
  );
  return { sentByThen: () => sent ?? Number.NaN };
};

/**
 * The login screen is slow to come, as on a phone that has to fetch it: the screen before stays drawn until `comes`.
 */
const loginScreenIsSlow = async (): Promise<{ comes: () => void }> => {
  // dynamic on purpose, as `openApp`'s are: the router is the open launch's own
  const { router } = await import("~/app/router.tsx");
  const { promise, resolve } = Promise.withResolvers<void>();
  router.routesById["/login/"].options.loader = () => promise;
  return { comes: () => resolve() };
};

/** The moves to a login screen that the app asks its router for from here on (the router's own redirects replace). */
const movesToLogin = async (): Promise<() => ReadonlyArray<string>> => {
  // dynamic on purpose, as `openApp`'s are: the router is the open launch's own
  const { router } = await import("~/app/router.tsx");
  const moves = vi.spyOn(router, "navigate");
  return () =>
    moves.mock.calls.flatMap(([asked]) =>
      String(asked.to).startsWith("/login") && asked.replace !== true ? [String(asked.to)] : [],
    );
};

describe("a device that was logged out from another one", () => {
  test.each(["open", "closed"] as const)(
    "account.logins-screen.12: with the app %s, the next thing done takes what was read off the device and opens the login, which does not say why",
    async (app) => {
      const files = cacheStorageHolding([PHOTO_FILE]);
      const { user } = await openApp("/calendar");
      await todayCell();
      await waitUntilSaved(TITLE);
      if (app === "open") await openApp("/settings");
      loginIsEnded();
      if (app === "open")
        await user.click(await screen.findByRole("link", { name: m.settings_logins() }));
      else await openApp("/calendar");

      await atLogin();
      await waitFor(() => expect(screen.queryByText(m.settings_logins())).toBeNull());
      expect(document.body.textContent).not.toMatch(/기기|로그아웃/);
      await waitFor(async () => expect(await rowsInTable("queryCache")).toEqual([]));
      expect(await files.kept()).toEqual([]);
    },
  );

  test("account.logins-screen.13: with no connection it opens what was read, and the login once it is connected", async () => {
    await seenThenCutOff(TITLE);
    await openApp("/calendar");
    await todayCell();
    expect(screen.queryByRole("button", { name: m.auth_google() })).toBeNull();
    loginIsEnded();
    act(restoreConnection);
    await atLogin();
  });

  test("account.logins-screen.14: two records and a photo that had not gone up stay, and go up when the same person signs in again", async () => {
    await seenThenCutOff(TITLE);
    const { user } = await openApp("/calendar");
    await openToday(user);
    await addPlan(user, "못 올린 일정 하나");
    await addPlan(user, "못 올린 일정 둘");
    const photo = newId("pho");
    await putFiles(deviceOf(), photo);
    await deviceOf().outbox.add(attachRow(photo, 1, { unsent: true }));

    loginIsEnded();
    act(restoreConnection);
    await atLogin();
    expect(await waitingWrites()).toHaveLength(3);
    expect(await rowsInTable("photos")).toHaveLength(1);
    expect(mockState().items.some((item) => item.title.startsWith("못 올린"))).toBe(false);

    serverBackToMock();
    takeFiles();
    await openApp("/calendar");
    await todayCell();
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 8000 });
    expect(
      mockState()
        .items.map((item) => item.title)
        .filter((title) => title.startsWith("못 올린")),
    ).toEqual(["못 올린 일정 하나", "못 올린 일정 둘"]);
    expect(onServer()).toContain(photo);
  });
});

describe("one end of a login, told by many answers (#230)", () => {
  test("the login is opened once, with where the person was going, and nothing of theirs is asked after the first refusal", async () => {
    const { user } = await openApp("/calendar");
    await todayCell();
    await untilReadsHaveLanded();
    const moves = await movesToLogin();
    const login = await loginScreenIsSlow();
    const ended = loginEndsOneAnswerAfterAnother();
    forgetSentRequests();

    await user.click(await screen.findByRole("link", { name: m.common_tab_day() }));
    await waitFor(() => expect(moves()).not.toEqual([]));
    // the other answers arrive, and what they set off goes out, while the screen before is still drawn
    await settle(1500);
    login.comes();
    await atLogin();
    await untilReadsHaveLanded();

    expect(moves()).toEqual(["/login"]);
    expect(new URLSearchParams(window.location.search).get("redirect")).toMatch(/^\/day/);
    expect(requestsSent().slice(ended.sentByThen())).toEqual([]);

    // and a read asked at the login is answered with the same refusal, on the device
    const { call, profileGet } = await import("~/shared/api/index.ts");
    forgetSentRequests();
    await expect(call(profileGet, undefined)).rejects.toMatchObject({ code: "AUTH_EXPIRED" });
    expect(requestsSent()).toEqual([]);
  });

  test("the invite found withdrawn after the login ran out still takes the person's store, and says so", async () => {
    const { user } = await openApp("/calendar");
    await todayCell();
    await untilReadsHaveLanded();
    await deviceOf().outbox.add(attachRow(newId("pho"), 1, { unsent: true }));
    const moves = await movesToLogin();
    const withdrawn = Promise.withResolvers<void>();
    serverUses(
      http.get("*/v1/profiles/me", async () => {
        await withdrawn.promise;
        return failure({ code: "MEMBER_DENIED", message: "the invite was withdrawn" });
      }),
      http.all("*/v1/*", () => failure({ code: "AUTH_EXPIRED", message: "the login ended" })),
    );
    // a read that was already out when the login ran out
    const { call, profileGet } = await import("~/shared/api/index.ts");
    const late = call(profileGet, undefined).catch(() => undefined);

    await user.click(await screen.findByRole("link", { name: m.common_tab_day() }));
    await atLogin();
    expect(await waitingWrites()).toHaveLength(1);

    withdrawn.resolve();
    await late;
    expect(await screen.findByText(m.auth_revoked_title())).toBeTruthy();
    await waitFor(async () => expect(await waitingWrites()).toEqual([]));
    expect(moves()).toEqual(["/login", "/login/revoked"]);
  });

  test("after the next sign-in the reads go out again, and the next end opens the login again", async () => {
    const { user } = await openApp("/calendar");
    await todayCell();
    await untilReadsHaveLanded();
    const moves = await movesToLogin();
    loginEndsOneAnswerAfterAnother();
    await user.click(await screen.findByRole("link", { name: m.common_tab_day() }));
    await atLogin();

    // another window of the device signs the same person in
    serverBackToMock();
    const mark = JSON.stringify({ id: "usr_seed001", name: "사용자 A", operator: false });
    localStorage.setItem("nabom.lastViewer", mark);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: "nabom.lastViewer", oldValue: null, newValue: mark }),
      );
    });
    // the person is back on the screen the end took them from, and it is read again
    const calendar = await screen.findByRole("link", { name: m.common_tab_calendar() });
    await untilReadsHaveLanded();

    loginEndsOneAnswerAfterAnother();
    await user.click(calendar);
    await atLogin();

    expect(moves()).toEqual(["/login", "/login"]);
  });
});
