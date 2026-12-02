// @vitest-environment jsdom
/**
 * A to-do in hand beside the day (from 600px, `날짜에 놓기`) is let go with Esc as with `그만두기`: the keyboard alone
 * gets out of putting as it gets out of every other choice of the screen. Esc in a layer over the day is the layer's.
 */
import { expect } from "vite-plus/test";
import { daysOpenAsTimetable, plan, scenario, today } from "./support/day-world.ts";
import { device, openApp, screen, serverIs, settle, useApp, waitFor } from "./support/dom.tsx";
import { m } from "~/shared/i18n/index.ts";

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

scenario(
  "schedule.list-order.54",
  "넓은 화면 하루 옆 언젠가 줄은 할 일 탭의 줄처럼 끝에 날짜에 놓기 알약이 있어 그것을 누르면 들고, 제목을 누르면 그 할 일이 열린다",
  async () => {
    const closet = {
      ...plan(today, "옷장 정리", { category: "todo" }),
      placement: { kind: "someday" },
    };
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [closet] as never;
      },
    });
    device.viewport(1440, 900);
    const { user } = await openApp("/day");
    const pill = await screen.findByRole("button", {
      name: m.plan_side_row({ title: "옷장 정리" }),
    });
    /* the same pill as the 할 일 tab's row: its words are `날짜에 놓기`, not the title */
    expect(pill.textContent).toBe(m.someday_promote());
    await user.click(pill);
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: m.plan_side_held({ title: "옷장 정리" }) })
          .getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(document.querySelector(HELD)?.textContent).toContain("옷장 정리");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.querySelector(HELD)).toBeNull());
    /* the title opens the to-do, as on the 할 일 tab */
    await user.click(
      screen.getByRole("button", { name: m.someday_detail({ title: "옷장 정리" }) }),
    );
    await waitFor(() => expect(window.location.pathname).toBe(`/someday/${closet.id}`));
  },
);
