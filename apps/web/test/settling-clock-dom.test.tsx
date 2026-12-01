// @vitest-environment jsdom
/**
 * A write the server applied is drawn until the reads it changes are made again, whatever the device's clock does: a
 * clock put back (by hand, by the network's time, or a read the device kept from before) does not make the reads the
 * device already has look newer than the write, and what was put on the day does not vanish a moment after it was put.
 */
import { afterEach, expect, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatClockRange } from "~/shared/lib/clock.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  untilSettled,
  useApp,
} from "./support/dom.tsx";
import { daysOpenAsTimetable, plan, scenario, today } from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

afterEach(() => {
  vi.restoreAllMocks();
});

const SHOES = "새 운동화 알아보기";

scenario(
  "schedule.list-order.37",
  "기기 시계가 한 시간 뒤로 간 뒤 언젠가의 할 일을 오후 2시에 놓아도 놓은 줄이 그날에 남는다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          { ...plan(today, SHOES, { category: "todo" }), placement: { kind: "someday" } },
        ] as never;
      },
    });
    device.viewport(390, 844);
    const { user } = await openApp("/someday");
    await user.click(
      await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }),
    );
    // the reads on the screen were made at the clock as it was; now it is an hour behind them and goes on from there. The
    // clock goes on by `performance.now()`, not by `Date.now()`: under a run's clock (`NABOM_TEST_NOW`) `Date` is a proxy
    // whose `now` reads the very function this replaces, and the two would call each other for ever
    const back = Date.now() - 3_600_000;
    const from = performance.now();
    vi.spyOn(Date, "now").mockImplementation(() => back + Math.round(performance.now() - from));
    await user.click(
      await screen.findByRole("button", {
        name: m.plan_place_slot({ hour: `${m.time_pm()} 2시` }),
      }),
    );
    await untilSettled();
    await settle(800);
    // the server has it on the day
    expect(
      mockState().items.some(
        (each) =>
          each.title === SHOES && each.placement.kind === "date" && each.placement.on === today,
      ),
    ).toBe(true);
    // the plan stands on the day once, as the server has it
    expect(document.querySelectorAll("[data-slot=placed-block]")).toHaveLength(1);
    expect(document.querySelector("[data-slot=placed-block]")?.textContent).toContain(
      formatClockRange("14:00", "15:00"),
    );
  },
);
