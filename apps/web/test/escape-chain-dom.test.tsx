// @vitest-environment jsdom
/**
 * The chain that decides what Esc takes away (D107, review 2026.12.02-4 arch-024-02 and arch-024-04): one Esc takes one
 * thing, the one on top; a layer over the page is asked first and wherever the focus is; a key that was taken is not
 * taken again; and a page that registers once keeps the same registration across its renders.
 */
import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { ESCAPE_RANK, useEscape, type EscapeRank } from "~/shared/lib/window/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { dayAt, daysOpenAsTimetable, plan, today } from "./support/day-world.ts";
import {
  device,
  openApp,
  screen,
  serverIs,
  settle,
  theDayAsDrawn,
  untilSettled,
  useApp,
  within,
} from "./support/dom.tsx";

useApp();
daysOpenAsTimetable();

function Joins({
  rank,
  active = true,
  take,
}: {
  readonly rank: EscapeRank;
  readonly active?: boolean;
  readonly take: () => void;
}) {
  useEscape(rank, active, take);
  return null;
}

const escape = (): boolean => fireEvent.keyDown(document.body, { key: "Escape" });

/** How many of the calls (to `addEventListener` or `removeEventListener` of the window) are about a key going down. */
const keydowns = (calls: ReadonlyArray<ReadonlyArray<unknown>>): number =>
  calls.filter(([type]) => type === "keydown").length;

describe("the chain of what Esc takes away", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll("[role=dialog]").forEach((layer) => layer.remove());
  });

  test("(arch-024-02) one Esc takes only the highest one that is there, in the order of D107: a carried row, a to-do in hand, the page beside, the screen", () => {
    const taken: Array<string> = [];
    const all = (carried: boolean, held: boolean, side: boolean) => (
      <>
        <Joins rank={ESCAPE_RANK.screen} take={() => taken.push("screen")} />
        <Joins rank={ESCAPE_RANK.side} active={side} take={() => taken.push("side")} />
        <Joins rank={ESCAPE_RANK.held} active={held} take={() => taken.push("held")} />
        <Joins rank={ESCAPE_RANK.carried} active={carried} take={() => taken.push("carried")} />
      </>
    );
    const view = render(all(true, true, true));
    escape();
    expect(taken).toEqual(["carried"]);
    view.rerender(all(false, true, true));
    escape();
    expect(taken).toEqual(["carried", "held"]);
    view.rerender(all(false, false, true));
    escape();
    expect(taken).toEqual(["carried", "held", "side"]);
    view.rerender(all(false, false, false));
    escape();
    expect(taken).toEqual(["carried", "held", "side", "screen"]);
  });

  test("(arch-024-02) a key is Esc only, and one that was already taken (defaultPrevented) is not taken again", () => {
    const take = vi.fn();
    render(<Joins rank={ESCAPE_RANK.held} take={take} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(take).not.toHaveBeenCalled();
    const taken = (event: Event) => event.preventDefault();
    document.addEventListener("keydown", taken);
    escape();
    document.removeEventListener("keydown", taken);
    expect(take).not.toHaveBeenCalled();
    escape();
    expect(take).toHaveBeenCalledTimes(1);
  });

  test("(arch-024-02) a layer that is in the document takes Esc from all of them, with the focus on the body or outside it", () => {
    const take = vi.fn();
    render(<Joins rank={ESCAPE_RANK.carried} take={take} />);
    for (const role of ["dialog", "alertdialog"]) {
      const layer = document.createElement("div");
      layer.setAttribute("role", role);
      document.body.append(layer);
      expect(document.activeElement).toBe(document.body);
      escape();
      layer.remove();
    }
    expect(take).not.toHaveBeenCalled();
    escape();
    expect(take).toHaveBeenCalledTimes(1);
  });

  test("(arch-024-04) it is joined once across renders, and what Esc does is what the last render gave", () => {
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const seen: Array<number> = [];
    const view = render(<Joins rank={ESCAPE_RANK.side} take={() => seen.push(0)} />);
    for (const at of [1, 2, 3])
      view.rerender(<Joins rank={ESCAPE_RANK.side} take={() => seen.push(at)} />);
    expect(keydowns(add.mock.calls)).toBe(1);
    expect(keydowns(remove.mock.calls)).toBe(0);
    escape();
    expect(seen).toEqual([3]);
    view.unmount();
    expect(keydowns(remove.mock.calls)).toBe(1);
    escape();
    expect(seen).toEqual([3]);
  });
});

test("(arch-024-04) the page beside the day keeps its Esc registration while what is under it is written and read again (one listener, not one per render)", async () => {
  const book = plan(today, "독서 모임", {
    when: { kind: "timed", start: "19:30", end: "21:30" },
  });
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [book] as never;
    },
  });
  device.viewport(1440, 900);
  const { user } = await openApp(dayAt(today));
  const day = await theDayAsDrawn(today);
  await user.click(
    await within(day).findByRole("button", { name: m.day_detail({ title: "독서 모임" }) }),
  );
  const field = await screen.findByRole("textbox", { name: m.plan_todos_add_plan() });
  await settle(400);
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  await user.type(field, "책 고르기{Enter}");
  await untilSettled();
  await within(screen.getByRole("region", { name: m.plan_todos_plan() })).findByText("책 고르기");
  expect(keydowns(add.mock.calls)).toBe(0);
  expect(keydowns(remove.mock.calls)).toBe(0);
  vi.restoreAllMocks();
});
