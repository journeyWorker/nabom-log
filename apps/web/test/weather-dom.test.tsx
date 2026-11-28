// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { MockState } from "../mocks/types.ts";
import { newId } from "~/shared/lib/ids.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { mockState, openApp, screen, serverIs, settle, useApp, waitFor } from "./support/dom.tsx";

useApp();

const MAPO = "11440";

/** The outdoor plan of the day after tomorrow at 2 to 4 in the afternoon: the mock's forecast has rain on that afternoon. */
const rainyPlan = (state: MockState): void => {
  state.weather.homeRegion = MAPO;
  state.items.push({
    id: newId("itm"),
    title: "한강 산책",
    category: "appointment",
    placement: { kind: "date", on: addDays(todayOf(), 2) },
    outcome: "open",
    when: { kind: "timed", start: "14:00", end: "16:00" },
    outdoor: true,
  } as never);
};

const slot = (): HTMLElement => screen.getByLabelText(m.day_weather_slot());

describe("the weather of the day", () => {
  test("before a place is chosen the date line offers 동네 고르기; choosing 마포구 puts the temperature there", async () => {
    serverIs();
    const { user } = await openApp("/");
    await user.click(await screen.findByRole("link", { name: m.weather_pick_region() }));
    await user.click(await screen.findByRole("button", { name: "마포구" }));
    // the choice goes back to the day, where the place of the weather now says the weather
    await waitFor(() => expect(slot().textContent).toMatch(/\d+°/), { timeout: 5_000 });
    expect(screen.queryByRole("link", { name: m.weather_pick_region() })).toBeNull();
    expect(mockState().weather.homeRegion).toBe(MAPO);
  });

  test("a rain notice for an outdoor plan is said at the top of today, and 그대로 둘게요 takes it away for good", async () => {
    serverIs({ seed: rainyPlan });
    const { user } = await openApp("/");
    const line = await screen.findByText(/한강 산책.*비 소식이 있어요/, undefined, {
      timeout: 5_000,
    });
    expect(line.textContent).toContain("다른 날로 옮길까요?");
    expect(screen.getByRole("button", { name: m.weather_notice_move() })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.weather_notice_keep() }));
    await waitFor(() => expect(screen.queryByText(/한강 산책.*비 소식이 있어요/)).toBeNull());
    expect(mockState().weather.dismissed).toHaveLength(1);
  });

  test("옮기기 opens the plan", async () => {
    serverIs({ seed: rainyPlan });
    const { user } = await openApp("/");
    await user.click(await screen.findByRole("button", { name: m.weather_notice_move() }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/day\/.+\/items\//));
  });

  test("a weather the server cannot give leaves the date line as it was, with no word of it", async () => {
    serverIs({ seed: (state) => (state.weather.homeRegion = MAPO) });
    await openApp("/");
    await settle(300);
    expect(slot().textContent).toMatch(/\d+°/);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

const KEYS = {
  p256dh: "BJnP977IHoXkuG1dDyTS7_wAjLoQblLikhgfsaNpso9KMVauS68_Lcbmx97SdSUnrmibhdnyRYCNRJyHBTOWgeE",
  auth: "abcdefghijklmnopqrstuv",
};

/** A browser that takes notifications: a worker with a push manager, and a permission that is given when asked. */
const withPush = async (
  answer: NotificationPermission,
  body: () => Promise<void>,
): Promise<void> => {
  let current: object | null = null;
  const subscription = {
    endpoint: "https://push.example.test/device-1",
    toJSON: () => ({ endpoint: "https://push.example.test/device-1", keys: KEYS }),
    unsubscribe: async () => {
      current = null;
      return true;
    },
  };
  const registration = {
    pushManager: {
      getSubscription: async () => current,
      subscribe: async () => (current = subscription),
    },
  };
  const notification = { permission: "default", requestPermission: async () => answer };
  Object.defineProperty(navigator, "serviceWorker", {
    value: { ready: Promise.resolve(registration) },
    configurable: true,
  });
  Object.defineProperty(window, "PushManager", { value: class {}, configurable: true });
  Object.defineProperty(window, "Notification", { value: notification, configurable: true });
  try {
    await body();
  } finally {
    Reflect.deleteProperty(navigator, "serviceWorker");
    Reflect.deleteProperty(window, "PushManager");
    Reflect.deleteProperty(window, "Notification");
  }
};

describe("the notifications of rain and snow", () => {
  test("a browser that cannot take them has no row in the settings' weather, and says nothing of it", async () => {
    serverIs();
    await openApp("/settings/weather");
    await screen.findByText(m.weather_source());
    expect(screen.queryByText(m.weather_notify())).toBeNull();
  });

  test("allowing them subscribes this device, and the row can turn them off again", async () => {
    serverIs();
    await withPush("granted", async () => {
      const { user } = await openApp("/settings/weather");
      const row = await screen.findByRole("button", { name: new RegExp(m.weather_notify()) });
      expect(row.textContent).toContain(m.weather_notify_off());
      await user.click(row);
      await waitFor(() => expect(mockState().weather.devices).toHaveLength(1));
      expect(mockState().weather.devices[0]?.endpoint).toBe("https://push.example.test/device-1");
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: new RegExp(m.weather_notify()) }).textContent,
        ).toContain(m.weather_notify_on()),
      );
      await user.click(screen.getByRole("button", { name: new RegExp(m.weather_notify()) }));
      await waitFor(() => expect(mockState().weather.devices).toHaveLength(0));
    });
  });

  test("a device that refuses is told so, with the way to turn them on, and has no button to press", async () => {
    serverIs();
    await withPush("denied", async () => {
      const { user } = await openApp("/settings/weather");
      await user.click(await screen.findByRole("button", { name: new RegExp(m.weather_notify()) }));
      expect(await screen.findByText(m.weather_notify_blocked())).toBeTruthy();
      expect(screen.getByText(m.weather_notify_blocked_way())).toBeTruthy();
      expect(screen.queryByRole("button", { name: new RegExp(m.weather_notify()) })).toBeNull();
      expect(mockState().weather.devices).toHaveLength(0);
    });
  });
});
