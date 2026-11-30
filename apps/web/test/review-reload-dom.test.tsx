// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { http } from "msw";
import { failure } from "../mocks/envelope.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { openApp, screen, serverUses, serverIs, settle, useApp } from "./support/dom.tsx";

useApp();

describe("review.reload.01: the look back opened right after the app was opened again", () => {
  test("review.reload.01: it begins, the day being asked of the server whatever the device restored a moment ago", async () => {
    serverIs({ empty: true });
    await openApp(`/day/${todayOf()}/review`);
    await screen.findByRole("region", { name: m.record_step_mood() });
    await settle();
    // the app is opened again a moment later: what the device restored was read before this page began
    Object.defineProperty(performance, "timeOrigin", { value: Date.now() + 1, configurable: true });
    await openApp(`/day/${todayOf()}/review`);
    expect(await screen.findByRole("region", { name: m.record_step_mood() })).toBeTruthy();
  }, 30_000);

  test("review.reload.02: a day that cannot be read says so with a retry, and no skeleton stays", async () => {
    serverIs({ empty: true });
    let refused = 0;
    serverUses(
      http.get("*/v1/days/*", () => {
        refused += 1;
        return failure({ code: "STORE_UNAVAILABLE", message: "the server refused the read" });
      }),
    );
    await openApp(`/day/${todayOf()}/review`);
    expect(await screen.findByText(m.record_day_unread(), {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: m.common_retry() })).toBeTruthy();
    expect(refused).toBeGreaterThan(0);
  }, 30_000);
});
