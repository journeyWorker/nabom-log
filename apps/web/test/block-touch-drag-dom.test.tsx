// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { useBlockGesture } from "~/entities/plan-item/model/use-block-gesture.ts";
import type { Span } from "~/entities/plan-item/model/time-steps.ts";

const title =
  "길게 누른 손가락이 그대로 움직이면 블록이 골라지고 몸통이 끌려 15분 단위로 통째로 옮겨 간다";

function Block({
  span,
  onSelect,
  onCommit,
}: {
  readonly span: Span;
  readonly onSelect: () => void;
  readonly onCommit: (span: Span) => Promise<unknown>;
}) {
  const gesture = useBlockGesture({
    span,
    selected: false,
    movable: true,
    onSelect,
    onPreview: () => undefined,
    onCommit,
  });
  return <div data-testid="block" {...gesture.body} />;
}

describe(`app.plan.09: ${title}`, () => {
  afterEach(() => vi.useRealTimers());

  test(`app.plan.09: ${title}`, async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    const onCommit = vi.fn(async () => undefined);
    const span = { start: 14 * 60, end: 15 * 60 };
    const view = render(<Block span={span} onSelect={onSelect} onCommit={onCommit} />);
    const block = view.getByTestId("block");
    fireEvent.pointerDown(block, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 100 });
    // held 300ms without moving: the block is chosen, and the same finger is still the one that drags
    vi.advanceTimersByTime(320);
    expect(onSelect).toHaveBeenCalledTimes(1);
    // 56px down is an hour (the hour is 56px): the body moves whole, on a quarter of an hour
    fireEvent.pointerMove(window, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 50,
      clientY: 156,
    });
    vi.advanceTimersByTime(40);
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 156 });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith({ start: 15 * 60, end: 16 * 60 });
    // a hold that lasted long does not let the click of its release through
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    expect(block.dispatchEvent(click)).toBe(false);
    view.unmount();
  });
});
