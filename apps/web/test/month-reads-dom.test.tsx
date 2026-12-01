// @vitest-environment jsdom
/**
 * The calendar asks the server for the months in the window once the scroll has stopped, not for every month it drew on
 * the way (arch-09): a fling across a year is a few reads of the months it ends on, and the holidays are one read for all.
 */
import { fireEvent } from "@testing-library/react";
import { act } from "react";
import { expect } from "vite-plus/test";
import {
  forgetSentRequests,
  openApp,
  requestsSent,
  settle,
  useApp,
  waitFor,
} from "./support/dom.tsx";
import { scenario } from "./support/day-world.ts";
import { todayOf } from "~/shared/lib/dates.ts";

useApp();

const today = todayOf();

/** The months' reads the calendar makes for each month it draws. */
const monthReads = (): ReadonlyArray<string> =>
  requestsSent().filter((request) =>
    /^QUERY \/v1\/(stickers|days|photos|plan-series\/expand)$/.test(request),
  );

const scrollerOf = (): HTMLElement => {
  const found = document.querySelector(`[data-date="${today}"]`)?.closest(".overflow-y-auto");
  if (!(found instanceof HTMLElement)) throw new Error("the calendar's scroller is not there");
  return found;
};

scenario(
  "app.reads.21",
  "달력을 빠르게 넘기는 동안에는 지나가는 달을 읽지 않고, 멈춘 뒤 창에 있는 달만 읽는다",
  async () => {
    await openApp("/calendar");
    await waitFor(() => expect(document.querySelector(`[data-date="${today}"]`)).not.toBeNull());
    await settle(500);
    const scroller = scrollerOf();
    let top = scroller.scrollTop;
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    });
    forgetSentRequests();
    // a fling: a year of months go by in moments, with no pause long enough to call it stopped. Each move is drawn
    // (`act` flushes it) and the next comes before any timer can run: a busy machine stretches an awaited step past the
    // 160ms the calendar waits for, which is a stop, not a fling
    for (let step = 1; step <= 40; step += 1)
      act(() => {
        top += 330;
        fireEvent.scroll(scroller);
      });
    expect(monthReads(), "while it moves").toEqual([]);
    await settle(900);
    // stopped: the months in the window (one or two) are read, four reads each at most
    const reads = monthReads();
    expect(reads.length, reads.join("\n")).toBeGreaterThan(0);
    expect(reads.length, reads.join("\n")).toBeLessThanOrEqual(12);
  },
);

scenario("app.reads.22", "공휴일은 달마다 읽지 않고 한 번에 모두 읽는다", async () => {
  await openApp("/calendar");
  await waitFor(() => expect(document.querySelector(`[data-date="${today}"]`)).not.toBeNull());
  await settle(800);
  expect(requestsSent().filter((request) => request === "QUERY /v1/holidays")).toHaveLength(1);
});
