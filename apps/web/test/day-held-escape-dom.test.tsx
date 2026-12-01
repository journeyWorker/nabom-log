// @vitest-environment jsdom
/**
 * A to-do in hand beside the day (from 600px, `날짜에 놓기`) is let go with Esc as with `그만두기`: the keyboard alone
 * gets out of putting as it gets out of every other choice of the screen. Esc in a layer over the day is the layer's.
 */
import { expect } from "vite-plus/test";
import { daysOpenAsTimetable, plan, scenario, today } from "./support/day-world.ts";
import { device, openApp, serverIs, settle, useApp, waitFor } from "./support/dom.tsx";

useApp();
daysOpenAsTimetable();

const HELD = "[data-slot=held-line]";

scenario(
  "schedule.list-order.39",
  "넓은 화면에서 언젠가 줄을 눌러 손에 든 뒤 Esc를 누르면 그만두기처럼 놓기를 그만둔다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          { ...plan(today, "옷장 정리", { category: "todo" }), placement: { kind: "someday" } },
        ] as never;
      },
    });
    device.viewport(1440, 900);
    const { user } = await openApp("/day");
    const row = await waitFor(() => {
      const found = document.querySelector<HTMLElement>(
        "[data-slot=side-rows] [data-slot=side-row]",
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await user.click(row);
    await waitFor(() => expect(row.getAttribute("aria-pressed")).toBe("true"));
    expect(document.querySelector(HELD)?.textContent).toContain("옷장 정리");
    await user.keyboard("{Escape}");
    await settle(400);
    expect(row.getAttribute("aria-pressed")).toBe("false");
    expect(document.querySelector(HELD)).toBeNull();
  },
);
