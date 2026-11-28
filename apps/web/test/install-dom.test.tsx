// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { device, openApp, screen, settle, useApp, waitFor } from "./support/dom.tsx";
import { todayCell } from "./support/flows.tsx";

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
  test("app.pwa.04: the iPhone's calendar offers the steps in a Safari tab, offers none once opened from the home screen, and offers them again in a tab", async () => {
    await onIphone(async () => {
      await openApp("/calendar");
      await todayCell();
      expect(await screen.findByRole("button", { name: m.install_ios_open() })).toBeTruthy();

      // opened from the home screen icon: a window of its own
      device.standalone(true);
      await openApp("/calendar");
      await todayCell();
      await settle(600);
      expect(screen.queryByRole("button", { name: m.install_ios_open() })).toBeNull();
      expect(screen.queryByText(m.install_title())).toBeNull();

      // the same device in a browser tab again
      device.standalone(false);
      await openApp("/calendar");
      await todayCell();
      await waitFor(() =>
        expect(screen.getByRole("button", { name: m.install_ios_open() })).toBeTruthy(),
      );
    });
  });
});
