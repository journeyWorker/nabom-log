// @vitest-environment jsdom
import "./support/dom-env.ts";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { pendingOrder } from "~/entities/plan-item/index.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { ReorderList } from "~/shared/ui/index.ts";

const row = (list: string, order: ReadonlyArray<string>, at: number): OutboxRow => ({
  key: `k${at}`,
  owner: "usr_t",
  operation: "list-orders.reorder",
  input: { list, order, today: "2026-12-01" },
  createdAt: at,
});

const names = (within: ParentNode = document): ReadonlyArray<string | undefined> =>
  [...within.querySelectorAll<HTMLElement>("[data-slot=reorder-row]")].map(
    (each) => each.dataset["name"],
  );

describe("schedule.list-order.16: an order made with no connection", () => {
  test("schedule.list-order.16: the last order waiting on the device is the list's, one the rule refuses is not drawn, and one the device did not keep puts the rows back", async () => {
    // two orders of the day waiting, and one of another list: the later of the day's is the one drawn
    const waiting = [
      row("day:2026-12-01", ["b", "a"], 1),
      row("someday", ["x"], 2),
      row("day:2026-12-01", ["c", "a", "b"], 3),
    ];
    expect(pendingOrder("day:2026-12-01", waiting)).toEqual(["c", "a", "b"]);
    expect(pendingOrder("day:2026-12-02", waiting)).toBeUndefined();
    // a name twice is refused by the server as by the rule here: it is not drawn, the order before it stays
    expect(
      pendingOrder("day:2026-12-01", [...waiting, row("day:2026-12-01", ["a", "a"], 4)]),
    ).toEqual(["c", "a", "b"]);

    // the device did not keep the write (`false`): the rows are back in the order the list was given
    render(
      <ReorderList
        items={["a", "b", "c"]}
        keyOf={(id) => id}
        nameOf={(id) => id}
        onReorder={async () => false}
      >
        {(id) => <span>{id}</span>}
      </ReorderList>,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: m.common_order_down({ name: "a" }) }));
    });
    expect(names()).toEqual(["a", "b", "c"]);
  });
});

describe("schedule.list-order.18: the keyboard's way where it has no way", () => {
  test("schedule.list-order.18: the first row has no 위로, the last no 아래로, a red day has neither, and 아래로 over it moves one place, the red day giving way as to a finger; 위로 brings it back", async () => {
    const { container } = render(
      <ReorderList
        items={["생일", "holiday:2026-12-25", "여행"]}
        keyOf={(id) => id}
        nameOf={(id) => id}
        fixed={(id) => id.startsWith("holiday:")}
        onReorder={() => undefined}
      >
        {(id) => <span>{id}</span>}
      </ReorderList>,
    );
    const button = (name: string) => screen.queryByRole("button", { name });
    expect(button(m.common_order_up({ name: "생일" }))).toBeNull();
    expect(button(m.common_order_down({ name: "여행" }))).toBeNull();
    expect(button(m.common_order_up({ name: "holiday:2026-12-25" }))).toBeNull();
    expect(button(m.common_order_down({ name: "holiday:2026-12-25" }))).toBeNull();
    expect(
      document.querySelector("[data-key='holiday:2026-12-25'] [data-slot=row-grip]"),
    ).toBeNull();
    const press = async (name: string): Promise<void> => {
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
      });
    };
    await press(m.common_order_down({ name: "생일" }));
    expect(names(container)).toEqual(["holiday:2026-12-25", "생일", "여행"]);
    await press(m.common_order_up({ name: "생일" }));
    expect(names(container)).toEqual(["생일", "holiday:2026-12-25", "여행"]);
    await press(m.common_order_down({ name: "생일" }));
    await press(m.common_order_down({ name: "생일" }));
    expect(names(container)).toEqual(["holiday:2026-12-25", "여행", "생일"]);
  });
});

describe("schedule.list-order.20: a red day next to the one row that can move", () => {
  test("schedule.list-order.20: with one event and one red day, the event has 아래로 and it puts the red day first, then 위로 brings it back", async () => {
    const { container } = render(
      <ReorderList
        items={["케이크 예약", "holiday:2026-12-25"]}
        keyOf={(id) => id}
        nameOf={(id) => id}
        fixed={(id) => id.startsWith("holiday:")}
        onReorder={() => undefined}
      >
        {(id) => <span>{id}</span>}
      </ReorderList>,
    );
    const button = (name: string) => screen.queryByRole("button", { name });
    expect(button(m.common_order_up({ name: "케이크 예약" }))).toBeNull();
    expect(button(m.common_order_up({ name: "holiday:2026-12-25" }))).toBeNull();
    expect(button(m.common_order_down({ name: "holiday:2026-12-25" }))).toBeNull();
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: m.common_order_down({ name: "케이크 예약" }) }),
      );
    });
    expect(names(container)).toEqual(["holiday:2026-12-25", "케이크 예약"]);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: m.common_order_up({ name: "케이크 예약" }) }),
      );
    });
    expect(names(container)).toEqual(["케이크 예약", "holiday:2026-12-25"]);
  });
});

describe("schedule.list-order.21: a move by a button is said and seen", () => {
  test("schedule.list-order.21: after 아래로 a reader hears the row's new place among all and the row is scrolled into sight", async () => {
    const seen: Array<string | undefined> = [];
    const scroll = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value(this: HTMLElement) {
        seen.push(this.dataset["key"]);
      },
    });
    try {
      const { container } = render(
        <ReorderList
          items={["물 마시기", "장보기", "빨래 개기", "책 반납하기"]}
          keyOf={(id) => id}
          nameOf={(id) => id}
          onReorder={() => undefined}
        >
          {(id) => <span>{id}</span>}
        </ReorderList>,
      );
      const view = within(container);
      const said = container.querySelector("[aria-live]");
      expect(said?.textContent).toBe("");
      await act(async () => {
        fireEvent.click(
          view.getByRole("button", { name: m.common_order_down({ name: "장보기" }) }),
        );
      });
      expect(said?.textContent).toBe(m.common_order_moved({ name: "장보기", at: 3, count: 4 }));
      expect(seen).toEqual(["장보기"]);
    } finally {
      if (scroll !== undefined) Object.defineProperty(Element.prototype, "scrollIntoView", scroll);
    }
  });
});

describe("schedule.list-order.29: a list of one row", () => {
  test("schedule.list-order.29: a row alone has no handle and no buttons, unless it can be carried out of its list", () => {
    const one = (outside?: { float: () => void; drop: () => void }) =>
      render(
        <ReorderList
          items={["혼자인 줄"]}
          keyOf={(id) => id}
          nameOf={(id) => id}
          onReorder={() => undefined}
          {...(outside === undefined ? {} : { outside })}
        >
          {(id) => <span>{id}</span>}
        </ReorderList>,
      ).container;
    const alone = one();
    expect(alone.querySelector("[data-slot=row-grip]")).toBeNull();
    expect(alone.querySelector("[data-move]")).toBeNull();
    const carried = one({ float: () => undefined, drop: () => undefined });
    expect(carried.querySelector("[data-slot=row-grip]")).not.toBeNull();
  });
});
