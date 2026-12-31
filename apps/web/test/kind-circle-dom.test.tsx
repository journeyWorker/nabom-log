// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { expect, test } from "vite-plus/test";
import { queryClient } from "~/app/query-client.ts";
import { datedEntries, type Entry } from "~/entities/plan-item/index.ts";
import { PlanRow } from "~/pages/calendar/ui/plan-row.tsx";
import { CATEGORIES } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  openApp,
  screen,
  serverIs,
  settle,
  theDayAsDrawn,
  untilSettled,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { addDays, formatShort } from "~/shared/lib/dates.ts";
import { euro } from "~/shared/lib/josa.ts";
import { dayAt, dayHolds, plan, scenario, today } from "./support/day-world.ts";

useApp();

const circleOf = (button: HTMLElement): HTMLElement =>
  button.querySelector("[data-slot=kind-circle]") as HTMLElement;

scenario(
  "app.kind.01",
  "하루 줄의 동그라미는 처음부터 종류의 옅은 면과 그림으로 채워져 있고, 해내면 그 위에 초록 스티커가 붙고 종류는 그대로 남는다",
  async () => {
    dayHolds(
      today,
      CATEGORIES.map((category, at) =>
        plan(today, `${category} 일`, {
          category,
          when: {
            kind: "timed",
            start: `${String(8 + at * 2).padStart(2, "0")}:00`,
            end: `${String(9 + at * 2).padStart(2, "0")}:00`,
          },
        } as never),
      ),
    );
    const { user } = await openApp(dayAt(today));
    const day = await theDayAsDrawn(today);
    for (const category of CATEGORIES) {
      const circle = circleOf(
        within(day).getByRole("button", { name: m.day_row_open({ title: `${category} 일` }) }),
      );
      expect(circle.dataset["kind"]).toBe(category);
      expect(circle.dataset["done"]).toBeUndefined();
      expect(circle.className).toContain(`bg-kind-${category}-soft`);
      // the kind's drawing is there, and no sticker is
      expect(circle.querySelectorAll("svg")).toHaveLength(1);
    }
    await user.click(
      within(day).getByRole("button", { name: m.day_row_open({ title: "appointment 일" }) }),
    );
    await untilSettled();
    const done = circleOf(
      within(await theDayAsDrawn(today)).getByRole("button", {
        name: m.day_row_done({ title: "appointment 일" }),
      }),
    );
    expect(done.dataset["kind"]).toBe("appointment");
    expect(done.dataset["done"]).toBe("");
    // the kind's drawing and the sticker are both on it
    expect(done.querySelectorAll("svg")).toHaveLength(2);
  },
);

test("a row that was checked drops its sticker once: turned into the acorn and back, the sticker is there as it is", async () => {
  const [open] = datedEntries({
    items: [plan(today, "병원") as never],
    occurrences: [],
    series: [],
  }) as [Entry];
  const done: Entry = { ...open, state: "done" };
  const nothing = (): void => undefined;
  const row = (entry: Entry, bonus: boolean) => (
    <QueryClientProvider client={queryClient}>
      <PlanRow entry={entry} bonus={bonus} onToggle={nothing} onOpen={nothing} onDefer={nothing} />
    </QueryClientProvider>
  );
  const { container, rerender, unmount } = render(row(open, false));
  /* the pieces that fly are a landing sticker's alone */
  const drop = () => container.querySelector("[data-slot=burst]");
  const circle = () => container.querySelector("[data-slot=kind-circle]");
  expect(drop()).toBeNull();
  rerender(row(done, false));
  expect(drop()).not.toBeNull();
  rerender(row(done, true));
  expect(circle()).toBeNull();
  rerender(row(done, false));
  expect((circle() as HTMLElement).dataset["done"]).toBe("");
  expect(drop()).toBeNull();
  unmount();
  await settle();
});

scenario(
  "app.kind.02",
  "할 일 탭 줄의 동그라미는 할 일 종류의 면과 그림으로 채워져 있다",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          {
            ...plan(today, "새 운동화 알아보기", { category: "todo" }),
            placement: { kind: "someday" },
          },
        ] as never;
      },
    });
    await openApp("/someday");
    const circle = circleOf(
      await screen.findByRole("button", { name: m.day_row_open({ title: "새 운동화 알아보기" }) }),
    );
    expect(circle.dataset["kind"]).toBe("todo");
    expect(circle.dataset["done"]).toBeUndefined();
    expect(circle.className).toContain("bg-kind-todo-soft");
    expect(circle.querySelectorAll("svg")).toHaveLength(1);
    // an open to-do is an empty square: a tick before it is done would read as done (C-640)
    expect(circle.querySelector("svg rect")).not.toBeNull();
    expect(circle.querySelector("svg path")).toBeNull();
  },
);

scenario("app.kind.03", "일정 화면 머리의 동그라미도 그 일정의 종류로 채워져 있다", async () => {
  const item = plan(today, "병원", { category: "important" });
  dayHolds(today, [item]);
  await openApp(`/day/${today}/items/${item.id}`);
  const circle = circleOf(
    await screen.findByRole("button", { name: m.day_row_open({ title: "병원" }) }),
  );
  expect(circle.dataset["kind"]).toBe("important");
  expect(circle.className).toContain("bg-kind-important-soft");
});

scenario("app.kind.04", "미룬 일정 줄에는 누를 동그라미가 없고 펜 화살표만 있다", async () => {
  const moved = plan(today, "미룬 일", {
    category: "todo",
    movedTo: { kind: "date", on: addDays(today, 1) },
  });
  dayHolds(today, [moved]);
  await openApp(dayAt(today));
  const day = await theDayAsDrawn(today);
  await within(day).findByText("미룬 일");
  expect(day.querySelector("[data-slot=kind-circle]")).toBeNull();
  expect(
    within(day).queryByRole("button", { name: m.day_row_open({ title: "미룬 일" }) }),
  ).toBeNull();
  const to = formatShort(addDays(today, 1));
  expect(
    within(day).getByRole("img", {
      name: m.day_row_postponed({ title: "미룬 일", to, ro: euro(to) }),
    }),
  ).toBeTruthy();
});

scenario(
  "app.kind.05",
  "달력 칸의 일정 표시는 종류의 면과 링뿐인 20px 동그라미이고 해낸 것에는 그 위에 초록 스티커가 붙는다",
  async () => {
    dayHolds(today, [
      plan(today, "병원", { category: "appointment" }),
      /* an event, not a to-do: a to-do has no place in a cell (D108) */
      plan(today, "엄마 생신", {
        category: "anniversary",
        outcome: "done",
        doneOn: today,
      } as never),
    ]);
    await openApp("/calendar");
    /* the cell draws the plans twice, the places (20px) and, from 96px wide, the titles (14px): the places are what is read */
    const placesOf = (found: HTMLElement | null): ReadonlyArray<HTMLElement> =>
      [...(found?.querySelectorAll<HTMLElement>("[data-slot=kind-circle]") ?? [])].filter(
        (circle) => circle.style.width === "20px",
      );
    const cell = await waitFor(() => {
      const found = document.querySelector(`button[data-date="${today}"]`) as HTMLElement | null;
      expect(placesOf(found)).toHaveLength(2);
      return found as HTMLElement;
    });
    const circles = placesOf(cell);
    // the face and the ring of the kind, 20px, and no drawing; the done one has the sticker and the open one has none
    expect(new Set(circles.map((circle) => circle.dataset["kind"]))).toEqual(
      new Set(["appointment", "anniversary"]),
    );
    for (const circle of circles) {
      expect(circle.style.width).toBe("20px");
      expect(circle.className).toContain(`bg-kind-${circle.dataset["kind"]}-soft`);
      expect(circle.querySelectorAll("svg")).toHaveLength(
        circle.dataset["done"] === undefined ? 0 : 1,
      );
    }
    expect(circles.filter((circle) => circle.dataset["done"] !== undefined)).toHaveLength(1);
  },
);
