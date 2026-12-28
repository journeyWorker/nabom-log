import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { resetState } from "../mocks/store.ts";
import { stickersInput } from "~/entities/routine/model/queries.ts";
import { failedIndexes, monthReadFailed } from "~/widgets/day-calendar/model/read-failed.ts";
import { MonthView } from "~/widgets/day-calendar/ui/month-view.tsx";
import { ApiError, call, queryKeyOf, stickersList } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf } from "./support/screen.ts";
import { inScenario, serveMock } from "./support/server.ts";
import { monthWorld } from "./support/world.ts";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  Link: ({ children }: { children: unknown }) => createElement("a", null, children as never),
}));

serveMock();
const today = todayOf();
const month = monthOf(today);

beforeEach(() => {
  resetState(today, true);
});

describe("the month's reads", () => {
  test("routine.check.11: one failed read of plans, stickers or days fails the month, and only the failed ones are read again", async () => {
    expect(monthReadFailed("success", "success", "success")).toBe(false);
    expect(monthReadFailed("success", "pending", "success")).toBe(false);
    expect(monthReadFailed("success", "error", "success")).toBe(true);
    expect(failedIndexes("success", "error", "error")).toEqual([1, 2]);
    expect(failedIndexes("error", "success", "pending")).toEqual([0]);

    // the mock server in its error scenario answers the sticker read as the real one does when its store is down
    await inScenario("error", async () => {
      const failure = await call(stickersList, stickersInput(month)).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(ApiError);
      expect((failure as ApiError).code).toBe("STORE_UNAVAILABLE");
    });

    // the screen, with the stickers read ended as that failure and the plans and days read well
    const key = queryKeyOf(stickersList, stickersInput(month));
    const reads = monthWorld(month).map((read) =>
      JSON.stringify(read.key) === JSON.stringify(key)
        ? { key, failed: new Error("STORE_UNAVAILABLE") }
        : read,
    );
    // a window that has its connection (the test's runtime says neither)
    vi.stubGlobal("navigator", { onLine: true });
    onTestFinished(() => void vi.unstubAllGlobals());
    const words = wordsOf(
      screenOf(
        createElement(MonthView, {
          month,
          openDay: undefined,
          onSelectDay: () => {},
        }),
        reads,
      ),
    );
    expect(words).toContain(m.calendar_load_title());
    // the server answered with the failure: nothing reads again by itself, and nothing is promised
    expect(words).not.toContain(m.errors_load_detail());
    expect(words).toContain(m.common_retry());
  });
});
