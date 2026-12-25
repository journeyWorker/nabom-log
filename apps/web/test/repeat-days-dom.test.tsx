// @vitest-environment jsdom
/**
 * A repeat the server has not got, on the screens of an app that has just been opened: the library that counts its days
 * is not there yet (each launch reads the app's modules anew, and `main.tsx`, which loads it ahead, is not run here).
 */
import { act } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { SEED_OWNER } from "./support/device-store.ts";
import {
  openApp,
  screen,
  serverCannotTakeWrites,
  settle,
  theDay,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const tomorrow = addDays(today, 1);
const TITLE = "물 주기";

/** A repeat of every day from today on, as the screens write it. */
const EVERY_DAY = {
  id: "ser_0193a000-0000-7000-8000-000000000001",
  title: TITLE,
  category: "todo",
  start: today,
  rrule: "FREQ=DAILY",
  // at a time: a row with none can be folded under the band's `N개 더`
  when: { kind: "timed", start: "10:00" },
} as const;

/** Puts the repeat on the device as a write of the open launch: no screen is left, so nothing waits for the library. */
const writeRepeat = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the store is the open launch's own
  const { enqueue } = await import("~/shared/outbox/index.ts");
  await act(async () => {
    await enqueue(SEED_OWNER, "plan-series.create", EVERY_DAY);
  });
};

describe("a repeat that waits on the device", () => {
  test("is on every day of it from the first look of the app opened again", async () => {
    serverCannotTakeWrites();
    await openApp("/settings");
    await writeRepeat();
    expect((await waitingWrites()).map((row) => row.operation)).toEqual(["plan-series.create"]);

    /* every look of the second day once its rows are read, and whether the repeat was in it */
    const looks: Array<boolean> = [];
    const look = (): void => {
      const rows = document.querySelector("[data-slot=day-scroll]");
      if (rows?.getAttribute("aria-busy") === "false")
        looks.push(document.body.textContent.includes(TITLE));
    };
    const watch = new MutationObserver(look);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true });
    try {
      await openApp(`/day/${tomorrow}`);
      const day = await theDay(tomorrow);
      await waitFor(() => expect(day.textContent).toContain(TITLE));
      await untilReadsHaveLanded();
    } finally {
      watch.disconnect();
    }
    expect(looks).not.toContain(false);
  });

  test("gets its other days on the screen that is open when the library comes late, with nothing else changed", async () => {
    serverCannotTakeWrites();
    await openApp(`/day/${tomorrow}`);
    const day = await theDay(tomorrow);
    await untilReadsHaveLanded();
    await writeRepeat();
    await settle();
    // only the day it starts on can be known without the library
    expect(day.textContent).not.toContain(TITLE);

    // dynamic on purpose, as above: this launch's own
    const { loadRepeatDays } = await import("~/entities/plan-item/index.ts");
    await act(loadRepeatDays);
    await waitFor(() => expect(day.textContent).toContain(TITLE));
    expect(screen.queryByText(m.errors_not_found_title())).toBeNull();
  });
});
