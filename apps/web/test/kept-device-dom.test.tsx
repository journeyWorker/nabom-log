// @vitest-environment jsdom
/** Giving the server this browser's notification address again as the app opens, and when not to (#145). */
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vite-plus/test";
import { CURRENT_LOGIN } from "../mocks/account/index.ts";
import type { MockState } from "../mocks/types.ts";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  cutConnection,
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  serverBackToMock,
  serverIs,
  serverSaysViewerIs,
  serverUses,
  settle,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  type Opened,
} from "./support/dom.tsx";
import { ENDPOINT, withPush } from "./support/push.ts";

useApp();

const given = (): number =>
  requestsSent().filter((request) => request === "POST /v1/push-subscriptions").length;

const notifySwitch = (): Promise<HTMLElement> =>
  screen.findByRole("switch", { name: m.weather_notify() });

/** The person turns them on in the settings, and the switch says so. */
const turnOn = async (): Promise<Opened> => {
  const settings = await openApp("/settings/weather");
  await settings.user.click(await notifySwitch());
  await waitFor(async () =>
    expect((await notifySwitch()).getAttribute("aria-checked")).toBe("true"),
  );
  expect(mockState().weather.devices).toHaveLength(1);
  return settings;
};

const opened = async (): Promise<void> => {
  forgetSentRequests();
  await openApp("/calendar");
  await untilReadsHaveLanded();
  await settle(300);
};

const withHome = (state: MockState): void => {
  state.weather.homeRegion = "11440";
};

describe("a browser that takes notifications", () => {
  test.each([
    ["has no address of it", []],
    [
      "has its address for a login that ended",
      [{ id: newId("psb"), endpoint: ENDPOINT, login: "old" }],
    ],
  ])(
    "account.logins-screen.15: when the server %s, opening the app gives it once",
    async (_, devices) => {
      serverIs({ seed: (state) => (state.weather.devices = [...devices]) });
      await withPush(
        "granted",
        async () => {
          await opened();
          expect(given()).toBe(1);
          expect(mockState().weather.devices).toMatchObject([
            { endpoint: ENDPOINT, login: CURRENT_LOGIN },
          ]);
          await opened();
          expect(given()).toBe(0);
        },
        { subscribed: true },
      );
    },
  );

  test("account.logins-screen.15: turned on in the settings and lost by the server alone, it is given again as the same person opens the app", async () => {
    serverIs({ seed: withHome });
    await withPush("granted", async () => {
      await turnOn();
      mockState().weather.devices = [];

      await opened();
      expect(given()).toBe(1);
      expect(mockState().weather.devices).toMatchObject([
        { endpoint: ENDPOINT, login: CURRENT_LOGIN },
      ]);
    });
  });

  test("account.logins-screen.15: opened with no connection, it is given once the connection is back", async () => {
    await openApp("/calendar");
    await untilReadsHaveLanded();
    await withPush(
      "granted",
      async () => {
        cutConnection();
        await openApp("/calendar");
        await settle(300);
        expect(mockState().weather.devices).toEqual([]);
        restoreConnection();
        await waitFor(() => expect(mockState().weather.devices).toHaveLength(1));
      },
      { subscribed: true },
    );
  });

  test("account.logins-screen.16: the address of who turned them on is not given for another person who signs in", async () => {
    serverIs({ seed: withHome });
    await withPush("granted", async () => {
      await turnOn();

      serverIs();
      serverSaysViewerIs({ id: "usr_other", name: "봄이" });
      await opened();
      expect(given()).toBe(0);
      expect(mockState().weather.devices).toEqual([]);
    });
  });

  test("account.logins-screen.16: an address the server has from before who turned them on was noted is not given for another person", async () => {
    serverIs({
      seed: (state) =>
        (state.weather.devices = [{ id: newId("psb"), endpoint: ENDPOINT, login: CURRENT_LOGIN }]),
    });
    await withPush(
      "granted",
      async () => {
        await opened();
        expect(given()).toBe(0);

        serverIs();
        serverSaysViewerIs({ id: "usr_other", name: "봄이" });
        await opened();
        expect(given()).toBe(0);
        expect(mockState().weather.devices).toEqual([]);
      },
      { subscribed: true },
    );
  });

  test("account.logins-screen.16: turned off with the server's answer lost, they stay off", async () => {
    serverIs({ seed: withHome });
    await withPush("granted", async () => {
      const { user } = await turnOn();
      serverUses(
        http.delete("*/v1/push-subscriptions/:id", () => {
          mockState().weather.devices = [];
          return HttpResponse.error();
        }),
      );
      await user.click(await notifySwitch());
      await waitFor(async () =>
        expect((await notifySwitch()).getAttribute("aria-checked")).toBe("false"),
      );
      serverBackToMock();

      await opened();
      expect(given()).toBe(0);
      expect(mockState().weather.devices).toEqual([]);
    });
  });

  test("account.logins-screen.16: notifications that were turned off stay off, though the browser kept its address", async () => {
    serverIs({ seed: withHome });
    await withPush(
      "granted",
      async () => {
        const { user } = await turnOn();
        await user.click(await notifySwitch());
        await waitFor(() => expect(mockState().weather.devices).toEqual([]));

        await opened();
        expect(given()).toBe(0);
        expect(mockState().weather.devices).toEqual([]);
      },
      { staysSubscribed: true },
    );
  });
});
