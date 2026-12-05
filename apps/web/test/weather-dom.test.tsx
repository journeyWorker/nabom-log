// @vitest-environment jsdom
import { describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { MockState } from "../mocks/types.ts";
import { newId } from "~/shared/lib/ids.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import {
  forgetSentRequests,
  goTo,
  mockState,
  openApp,
  pageOfPlan,
  requestsSent,
  screen,
  serverGivesNoDaysFirst,
  serverIs,
  settle,
  useApp,
  waitFor,
} from "./support/dom.tsx";
import { daysOpenAsTimetable } from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

let seen: "visible" | "hidden" = "visible";
Object.defineProperty(document, "visibilityState", { configurable: true, get: () => seen });
/** The app goes to the back and comes forward again, as a phone's does. */
const turn = (next: "visible" | "hidden"): void => {
  seen = next;
  /* a browser fires it at the document and it bubbles to the window, where the query client listens */
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
};

const MAPO = "11440";

/** The outdoor plan of the day after tomorrow at 2 to 4 in the afternoon: the mock's forecast has rain on that afternoon. */
const rainyPlan = (state: MockState): void => {
  state.weather.homeRegion = MAPO;
  const id = newId("itm");
  state.items.push({
    id,
    chainRoot: id,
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
  test("weather.web.01: before a place is chosen the date line offers 날씨 볼 동네 고르기; choosing 마포구 puts the temperature there", async () => {
    serverIs();
    const { user } = await openApp("/");
    await user.click(await screen.findByRole("link", { name: m.weather_pick_region() }));
    await user.click(await screen.findByRole("option", { name: "마포구" }));
    // the choice goes back to the day, where the place of the weather now says the weather
    await waitFor(() => expect(slot().textContent).toMatch(/\d+°/), { timeout: 5_000 });
    expect(screen.queryByRole("link", { name: m.weather_pick_region() })).toBeNull();
    expect(mockState().weather.homeRegion).toBe(MAPO);
  });

  test("weather.web.02: a rain notice for an outdoor plan is said at the top of today, and 그대로 둘게요 takes it away for good", async () => {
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

  test("weather.web.03: 옮기기 opens the place screen holding the plan, on the day of the rain", async () => {
    serverIs({ seed: rainyPlan });
    const { user } = await openApp("/");
    await user.click(await screen.findByRole("button", { name: m.weather_notice_move() }));
    await waitFor(() => expect(window.location.pathname).toBe("/someday/place"));
    const search = new URLSearchParams(window.location.search);
    expect(search.get("ids")).toBe(
      mockState().items.find((each) => each.title === "한강 산책")?.id,
    );
    expect(search.get("from")).toBe(search.get("d"));
  });

  test("weather.web.19: today says the temperature that was measured, not the forecast's for the hour", async () => {
    serverIs({ seed: withHome });
    await openApp("/");
    await waitFor(() => expect(slot().textContent).toMatch(/8°/), { timeout: 5_000 });
  });

  test("weather.web.21: a place chosen in the settings fills the weather of the day when it is opened again, with no wait and no reload", async () => {
    serverIs();
    const { user } = await openApp("/");
    // the day was read with no place: the weather is nothing and the way to choose one is there
    await screen.findByRole("link", { name: m.weather_pick_region() });
    await goTo("/settings/weather");
    await user.click(await screen.findByRole("link", { name: new RegExp(m.weather_region()) }));
    await user.click(await screen.findByRole("option", { name: "마포구" }));
    await screen.findByText(m.weather_source());
    await goTo("/day");
    await waitFor(() => expect(slot().textContent).toMatch(/\d+°/), { timeout: 3_000 });
    expect(screen.queryByRole("link", { name: m.weather_pick_region() })).toBeNull();
  });

  test("weather.web.22: a server that has no days for the place yet shows a mark in the place of the weather, and what it gives later fills it when the app is come back to", async () => {
    serverIs({ seed: withHome });
    const lag = serverGivesNoDaysFirst(1, 300);
    await openApp("/");
    // the read is on its way: the place holds a mark of its own size, and no word of it
    await waitFor(() =>
      expect(document.querySelector("[data-slot=weather-waiting]")).not.toBeNull(),
    );
    await waitFor(() => expect(lag.given()).toBe(1));
    await settle(500);
    expect(slot().textContent).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
    // the empty answer is good for no time: the app coming back reads it again, and the weather is there
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 1_000 });
    try {
      turn("hidden");
      turn("visible");
      await waitFor(() => expect(slot().textContent).toMatch(/\d+°/), { timeout: 3_000 });
    } finally {
      vi.useRealTimers();
    }
  });

  test("weather.web.23: `날씨 볼 동네 고르기` stands in the weather's own line, on one line, apart from the door to the look back", async () => {
    serverIs();
    await openApp("/");
    const link = await screen.findByRole("link", { name: m.weather_pick_region() });
    const line = link.closest("div");
    expect(line?.querySelector("[data-slot=weather]")).not.toBeNull();
    expect(line?.lastElementChild?.contains(link)).toBe(true);
    expect(line?.querySelector("[data-slot=face-slot]")).toBeNull();
    expect(link.className).toContain("whitespace-nowrap");
    expect(slot().textContent).toBe("");
  });

  test("weather.web.04: a weather the server cannot give leaves the date line as it was, with no word of it", async () => {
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

const withHome = (state: MockState): void => {
  state.weather.homeRegion = MAPO;
};

const notifySwitch = (): Promise<HTMLElement> =>
  screen.findByRole("switch", { name: m.weather_notify() });

describe("the notifications of rain and snow", () => {
  test("weather.web.05: a browser that cannot take them has no row in the settings' weather, and says nothing of it", async () => {
    serverIs();
    await openApp("/settings/weather");
    await screen.findByText(m.weather_source());
    expect(screen.queryByText(m.weather_notify())).toBeNull();
  });

  test("weather.web.06: the place row shows what is chosen or `정하지 않음`, and the switch waits for a place", async () => {
    serverIs();
    await withPush("granted", async () => {
      await openApp("/settings/weather");
      const row = await screen.findByRole("link", { name: new RegExp(m.weather_region()) });
      expect(row.textContent).toContain(m.weather_region_unset());
      const toggle = await notifySwitch();
      expect(
        toggle.hasAttribute("disabled") || toggle.getAttribute("aria-disabled") === "true",
      ).toBe(true);
      expect(screen.getByText(m.weather_notify_need_region())).toBeTruthy();
    });
  });

  test("weather.web.07: allowing them subscribes this device, and the switch can turn them off again", async () => {
    serverIs({ seed: withHome });
    await withPush("granted", async () => {
      const { user } = await openApp("/settings/weather");
      const row = await screen.findByRole("link", { name: new RegExp(m.weather_region()) });
      expect(row.textContent).toContain("마포구");
      const toggle = await notifySwitch();
      expect(toggle.getAttribute("aria-checked")).toBe("false");
      await user.click(toggle);
      await waitFor(() => expect(mockState().weather.devices).toHaveLength(1));
      expect(mockState().weather.devices[0]?.endpoint).toBe("https://push.example.test/device-1");
      await waitFor(async () =>
        expect((await notifySwitch()).getAttribute("aria-checked")).toBe("true"),
      );
      await user.click(await notifySwitch());
      await waitFor(() => expect(mockState().weather.devices).toHaveLength(0));
    });
  });

  test("weather.web.08: a device that refuses is told so, with the way to turn them on, and has no switch to press", async () => {
    serverIs({ seed: withHome });
    await withPush("denied", async () => {
      const { user } = await openApp("/settings/weather");
      await user.click(await notifySwitch());
      expect(await screen.findByText(m.weather_notify_blocked())).toBeTruthy();
      expect(screen.getByText(m.weather_notify_blocked_way())).toBeTruthy();
      expect(screen.queryByRole("switch", { name: m.weather_notify() })).toBeNull();
      expect(mockState().weather.devices).toHaveLength(0);
    });
  });

  test("weather.web.09: turning `야외` on asks once: 알림 받기 subscribes this device; the question is not asked again", async () => {
    serverIs({ seed: withHome });
    await withPush("granted", async () => {
      const { user } = await openApp(pageOfPlan());
      const outdoor = await screen.findByRole("switch", { name: m.plan_outdoor_label() });
      // a plan that is not outdoors asks nothing until the switch is turned on
      expect(screen.queryByText(m.weather_ask())).toBeNull();
      await user.click(outdoor);
      expect(await screen.findByText(m.weather_ask())).toBeTruthy();
      await user.click(screen.getByRole("button", { name: m.weather_ask_yes() }));
      await waitFor(() => expect(mockState().weather.devices).toHaveLength(1));
      await waitFor(() => expect(screen.queryByText(m.weather_ask())).toBeNull());
    });
  });

  test("weather.web.10: `괜찮아요` closes the question for this device: turning `야외` on again does not ask", async () => {
    serverIs({ seed: withHome });
    await withPush("granted", async () => {
      const { user } = await openApp(pageOfPlan());
      const outdoor = await screen.findByRole("switch", { name: m.plan_outdoor_label() });
      await user.click(outdoor);
      await user.click(await screen.findByRole("button", { name: m.weather_ask_no() }));
      await waitFor(() => expect(screen.queryByText(m.weather_ask())).toBeNull());
      await user.click(outdoor);
      await user.click(outdoor);
      await settle(400);
      expect(screen.queryByText(m.weather_ask())).toBeNull();
      expect(mockState().weather.devices).toHaveLength(0);
    });
  });
});

const outdoorPlan = (title: string, on: string, start: string, end: string) => {
  const id = newId("itm");
  return {
    id,
    chainRoot: id,
    title,
    category: "appointment",
    placement: { kind: "date", on },
    outcome: "open",
    when: { kind: "timed", start, end },
    outdoor: true,
  };
};

describe("the weather on the blocks, the axis and the calendar", () => {
  const twoRainy = (state: MockState): void => {
    state.weather.homeRegion = MAPO;
    const on = addDays(todayOf(), 2);
    state.items.push(
      outdoorPlan("한강 산책", on, "14:00", "16:00") as never,
      outdoorPlan("자전거", on, "10:00", "11:00") as never,
    );
  };

  test("weather.web.11: the block of an outdoor plan with rain says 비 소식 in its time line; the axis has the strip of the wet hours", async () => {
    serverIs({ seed: twoRainy });
    await openApp(`/day/${addDays(todayOf(), 2)}`);
    const block = await screen.findAllByText(m.weather_news_rain(), undefined, { timeout: 5_000 });
    expect(block.length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(
        document.querySelector("[data-slot=rain-bands] [data-kind]:not([inert] *)"),
      ).not.toBeNull(),
    );
  });

  test("weather.web.12: a day with rain is named so in the calendar cell", async () => {
    serverIs({ seed: twoRainy });
    const on = addDays(todayOf(), 2);
    await openApp(`/calendar?m=${on.slice(0, 7)}`);
    const cells = await screen.findAllByRole(
      "button",
      { name: new RegExp(m.weather_news_rain()) },
      { timeout: 5_000 },
    );
    expect(cells.length).toBeGreaterThan(0);
  });

  test("weather.web.13: with several notices the line says 외 1개; 보기 lists them; 그대로 둘게요 leaves them all", async () => {
    serverIs({ seed: twoRainy });
    const { user } = await openApp("/");
    const line = await screen.findByText(/외 1개에 비 소식이 있어요/, undefined, {
      timeout: 5_000,
    });
    expect(line).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.weather_notice_view() }));
    const list = await screen.findByRole("list", { name: m.weather_notice_list({ count: 2 }) });
    expect(list.querySelectorAll("li")).toHaveLength(2);
    // the line's own button leaves both where they are
    const keeps = screen.getAllByRole("button", { name: m.weather_notice_keep() });
    await user.click(keeps[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByText(/외 1개에 비 소식이 있어요/)).toBeNull());
    expect(mockState().weather.dismissed).toHaveLength(2);
  });

  test("weather.web.14: a row of the open list leaves only its own plan", async () => {
    serverIs({ seed: twoRainy });
    const { user } = await openApp("/");
    await user.click(await screen.findByRole("button", { name: m.weather_notice_view() }));
    const list = await screen.findByRole("list", { name: m.weather_notice_list({ count: 2 }) });
    const own = list.querySelector("li button:last-of-type") as HTMLElement;
    await user.click(own);
    await waitFor(() => expect(mockState().weather.dismissed).toHaveLength(1));
    // one is left: the line speaks of it alone
    await waitFor(() => expect(screen.queryByText(/외 1개/)).toBeNull());
    expect(await screen.findByRole("button", { name: m.weather_notice_move() })).toBeTruthy();
  });

  test("weather.web.15: coming back to the app reads the weather again", async () => {
    serverIs({ seed: withHome });
    await openApp("/");
    await screen.findByLabelText(m.day_weather_slot());
    await settle(300);
    forgetSentRequests();
    // the reads were made more than the stale time ago
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 6 * 60_000 });
    try {
      turn("hidden");
      turn("visible");
      await waitFor(() =>
        expect(requestsSent().some((each) => each.endsWith("/v1/weather-days"))).toBe(true),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
