// @vitest-environment jsdom
/**
 * A calendar that scrolls draws the days that came into the window and no others again (arch-26): the cells are drawn
 * again only when what they show changed, so a scroll across a month costs about a month of cells, not every month held.
 */
import { fireEvent } from "@testing-library/react";
import { act } from "react";
import { expect, vi } from "vite-plus/test";
import { openApp, settle, useApp, waitFor } from "./support/dom.tsx";
import { scenario } from "./support/day-world.ts";
import { todayOf } from "~/shared/lib/dates.ts";

const drawn = vi.hoisted(() => ({ cells: 0 }));

/* every day of the calendar is one `Pressable`: how many are drawn is how many cells were drawn */
vi.mock("~/shared/ui/index.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/shared/ui/index.ts")>();
  const { createElement } = await import("react");
  const Pressable = (props: Parameters<typeof actual.Pressable>[0]) => {
    if ("data-date" in props) drawn.cells += 1;
    return createElement(actual.Pressable, props);
  };
  return { ...actual, Pressable };
});

useApp();

const today = todayOf();

scenario(
  "app.perf.01",
  "달력을 한 달 넘기면 새로 들어온 달의 날짜 칸만 다시 그리고, 이미 그려 둔 달의 칸은 다시 그리지 않는다",
  async () => {
    await openApp("/calendar");
    await waitFor(() => expect(document.querySelector(`[data-date="${today}"]`)).not.toBeNull());
    await settle(700);
    const scroller = document.querySelector(`[data-date="${today}"]`)?.closest(".overflow-y-auto");
    if (!(scroller instanceof HTMLElement)) throw new Error("the calendar's scroller is not there");
    let top = scroller.scrollTop;
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    });
    const held = document.querySelectorAll("[data-date]").length;
    expect(held).toBeGreaterThan(60);
    drawn.cells = 0;
    await act(async () => {
      top += 700;
      fireEvent.scroll(scroller);
    });
    await settle(400);
    // the months that came in are drawn (about 42 cells each), the ones that were there are not drawn again
    expect(drawn.cells, `${held} cells held`).toBeLessThanOrEqual(held * 0.75);
  },
);
