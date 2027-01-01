// @vitest-environment jsdom
/** The growth tab's routine bars as a month is stepped to: the bar and its number go from the month before to this one. */
import "./support/dom-env.ts";
import type { RoutineState } from "@nabom/domain";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { RoutineBars } from "~/pages/growth/ui/routine-bars.tsx";
import { m } from "~/shared/i18n/index.ts";

const routine = {
  id: "rtn_01930000-0000-7000-8000-000000000001",
  name: "스트레칭",
  color: "green",
  order: 1,
  createdOn: "2026-11-01",
  dayRules: [{ from: "2026-11-01", days: [0, 1, 2, 3, 4, 5, 6] }],
} as unknown as RoutineState;

const row = { routineId: routine.id, occurrences: 10 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a first frame timed before the step leaves the bar and its number between the month before and this one", () => {
  const frames: Array<FrameRequestCallback> = [];
  vi.stubGlobal("requestAnimationFrame", (tick: FrameRequestCallback) => frames.push(tick));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const frameAt = (time: number): void =>
    act(() => {
      for (const tick of frames.splice(0)) tick(time);
    });
  const asked = performance.now();
  render(
    <RoutineBars
      month="2026-12"
      rows={[{ ...row, stuck: 8, done: 8 }]}
      before={[{ ...row, stuck: 2, done: 2 }]}
      routines={new Map([[routine.id, routine]])}
    />,
  );
  const bar = screen.getByRole("progressbar");
  // a browser tells a frame the time it began, which can be before the step that asked for it: counted from before the
  // bars were drawn, so it is early however long the drawing took
  frameAt(asked - 50);
  // a bar given a value out of its range carries none
  expect(bar.getAttribute("aria-valuenow")).toBe("20");
  expect(bar.getAttribute("aria-label")).toBe(
    m.growth_routine_row({ name: routine.name, stuck: 2, occurrences: 10 }),
  );
  // and goes on to this month's
  frameAt(performance.now() + 1000);
  expect(bar.getAttribute("aria-valuenow")).toBe("80");
  expect(bar.getAttribute("aria-label")).toBe(
    m.growth_routine_row({ name: routine.name, stuck: 8, occurrences: 10 }),
  );
});
