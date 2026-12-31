// @vitest-environment jsdom
/**
 * One row by itself, with no app open: the files that open the app read its modules anew for each launch, and a row
 * imported beside them would be of another launch than the screen's.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { expect, test } from "vite-plus/test";
import { queryClient } from "~/app/query-client.ts";
import { datedEntries, type Entry } from "~/entities/plan-item/index.ts";
import { PlanRow } from "~/pages/calendar/ui/plan-row.tsx";
import { plan, today } from "./support/day-world.ts";
import { settle } from "./support/dom.tsx";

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
