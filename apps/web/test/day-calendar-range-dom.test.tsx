// @vitest-environment jsdom
/**
 * The range mode of the one calendar (D63) as a person uses it: a day before the start is a new start, and a day before
 * `min` is not pressed. (A file of its own: a calendar drawn beside the app is one per test.)
 */
import { openApp, serverIs, settle, useApp, waitFor } from "./support/dom.tsx";
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect } from "vite-plus/test";
import { queryClient } from "~/app/query-client.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { DayCalendar, type Picked } from "~/widgets/day-calendar/index.ts";
import { scenario } from "./support/day-world.ts";

useApp();

const today = todayOf();

function RangeProbe({ min }: { readonly min?: string }) {
  const [picked, setPicked] = useState<Picked | undefined>(undefined);
  return (
    <>
      <output data-testid="picked">
        {picked === undefined ? "-" : `${picked.from}~${picked.to ?? ""}`}
      </output>
      <DayCalendar mode="range" selected={picked} onChange={setPicked} min={min} />
    </>
  );
}

const withClient = (child: React.ReactNode) =>
  render(<QueryClientProvider client={queryClient}>{child}</QueryClientProvider>);

const cellIn = (root: ParentNode, date: string): HTMLElement =>
  root.querySelector(`[data-date="${date}"]`) as HTMLElement;

scenario(
  "app.calendar.19",
  "시작보다 앞의 날을 누르면 새 시작이 되고 끝은 비워지며 min 앞의 날은 눌리지 않는다",
  async () => {
    serverIs({ empty: true });
    await openApp("/calendar");
    const user = userEvent.setup();
    const { container, unmount } = withClient(<RangeProbe min={today} />);
    const first = addDays(today, 6);
    const earlier = addDays(today, 3);
    await waitFor(() => expect(cellIn(container, first)).not.toBeNull());
    const picked = (): string | null | undefined =>
      container.querySelector("[data-testid=picked]")?.textContent;
    await user.click(cellIn(container, first));
    await user.click(cellIn(container, earlier));
    expect(picked()).toBe(`${earlier}~`);
    // a day before `min` is not pressed at all
    const before = cellIn(container, addDays(today, -1));
    expect((before as HTMLButtonElement).disabled).toBe(true);
    await user.click(before);
    expect(picked()).toBe(`${earlier}~`);
    unmount();
    await settle();
  },
);
