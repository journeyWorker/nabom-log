// @vitest-environment jsdom
/**
 * A write the server applied is drawn until the reads it changes are made again, whatever the device's clock does: a
 * clock put back (by hand, by the network's time, or a read the device kept from before) does not make the reads the
 * device already has look newer than the write, and what was put on the day does not vanish a moment after it was put;
 * nor does it make the reads made after the write look older than it, and a later write of the same plan is not covered
 * by it.
 */
import { afterEach, expect, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatClockRange } from "~/shared/lib/clock.ts";
import {
  device,
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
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

/**
 * The device's clock is an hour behind what it was when the screen's reads were made, and goes on from there. It goes on
 * by `performance.now()`, not by `Date.now()`: under a run's clock (`NABOM_TEST_NOW`) `Date` is a proxy whose `now` reads
 * the very function this replaces, and the two would call each other for ever.
 */
const clockGoesBackAnHour = (): void => {
  const back = Date.now() - 3_600_000;
  const from = performance.now();
  vi.spyOn(Date, "now").mockImplementation(() => back + Math.round(performance.now() - from));
};

/** A to-do of 언젠가 held on the place screen at 390px, the screen's reads landed: and its free place of 2 pm. */
const holdShoes = async () => {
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
  await user.click(await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) }));
  const twoPm = await screen.findByRole("button", {
    name: m.day_slot_place({ hour: `${m.time_pm()} 2시` }),
  });
  return { user, twoPm };
};

scenario(
  "schedule.list-order.37",
  "기기 시계가 한 시간 뒤로 간 뒤 언젠가의 할 일을 오후 2시에 놓아도 놓은 줄이 그날에 남는다",
  async () => {
    const { user, twoPm } = await holdShoes();
    // the reads on the screen were made at the clock as it was; now it is an hour behind them
    clockGoesBackAnHour();
    await user.click(twoPm);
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

scenario(
  "schedule.list-order.40",
  "기기 시계가 한 시간 뒤로 간 동안 오후 2시에 놓은 할 일을 되돌리면 언젠가로 돌아간 그대로 보이고 읽기를 거듭하지 않는다",
  async () => {
    const { user, twoPm } = await holdShoes();
    clockGoesBackAnHour();
    await user.click(twoPm);
    await untilSettled();
    // the same plan is written again: the undo of the toast gives it back to 언젠가
    await user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await untilSettled();
    await settle(800);
    expect(mockState().items.find((each) => each.title === SHOES)?.placement).toEqual({
      kind: "someday",
    });
    // the day shows what the server has: the plan is not on it, whatever the write before the undo said
    expect(document.querySelectorAll("[data-slot=placed-block]")).toHaveLength(0);
    // nothing the device drew is behind what it read: showing the app again reads nothing again
    forgetSentRequests();
    document.dispatchEvent(new Event("visibilitychange"));
    await settle(800);
    expect(requestsSent().filter((request) => /^(GET|QUERY) /.test(request))).toEqual([]);
  },
);
