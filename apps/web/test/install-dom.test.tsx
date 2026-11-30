// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { act } from "@testing-library/react";
import { device, openApp, screen, settle, theDay, useApp, waitFor } from "./support/dom.tsx";

useApp();

const IOS_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

/** The device is an iPhone with Safari for the time `body` runs. */
const onIphone = async (body: () => Promise<void>): Promise<void> => {
  const was = Object.getOwnPropertyDescriptor(navigator, "userAgent");
  Object.defineProperty(navigator, "userAgent", { value: IOS_SAFARI, configurable: true });
  Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true });
  try {
    await body();
  } finally {
    if (was === undefined) Reflect.deleteProperty(navigator, "userAgent");
    else Object.defineProperty(navigator, "userAgent", was);
    Reflect.deleteProperty(navigator, "maxTouchPoints");
  }
};

describe("app.pwa.04: the app from the home screen and in a browser tab", () => {
  test("app.pwa.04: the iPhone's first screen offers the steps in a Safari tab, offers none once opened from the home screen, and offers them again in a tab", async () => {
    await onIphone(async () => {
      await openApp("/");
      await theDay();
      expect(await screen.findByRole("button", { name: m.install_ios_open() })).toBeTruthy();

      // opened from the home screen icon: a window of its own
      device.standalone(true);
      await openApp("/");
      await theDay();
      await settle(600);
      expect(screen.queryByRole("button", { name: m.install_ios_open() })).toBeNull();
      expect(screen.queryByText(m.install_title())).toBeNull();

      // the same device in a browser tab again
      device.standalone(false);
      await openApp("/");
      await theDay();
      await waitFor(() =>
        expect(screen.getByRole("button", { name: m.install_ios_open() })).toBeTruthy(),
      );
    });
  });
});

describe("the line that offers the home screen on Android", () => {
  test("is not drawn over a day that is already open when Chrome says the app can be installed, and is there the next time the day opens", async () => {
    const { user } = await openApp("/");
    await theDay();
    await settle(600);
    // Chrome says so some moments after the page: the person is already reading
    const offer = Object.assign(new Event("beforeinstallprompt"), {
      prompt: () => Promise.resolve(),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    act(() => void window.dispatchEvent(offer));
    await settle(600);
    expect(screen.queryByText(m.install_title())).toBeNull();
    expect(screen.queryByRole("button", { name: m.install_button() })).toBeNull();

    await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
    await user.click(await screen.findByRole("link", { name: m.common_tab_day() }));
    await theDay();
    expect(await screen.findByRole("button", { name: m.install_button() })).toBeTruthy();
  });
});
