// @vitest-environment jsdom
/** The device whose login was ended from another one (#145): what goes from it, what it says, and what it keeps. */
import { act } from "@testing-library/react";
import { http } from "msw";
import { describe, expect, test } from "vite-plus/test";
import { failure } from "../mocks/envelope.ts";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  mockState,
  openApp,
  restoreConnection,
  screen,
  serverBackToMock,
  serverUses,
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
