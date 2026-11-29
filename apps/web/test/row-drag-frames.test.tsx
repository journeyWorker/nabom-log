// @vitest-environment jsdom
/**
 * A row carried over the day does its work when it moves, not at every frame it is held still (arch-26): the screen is
 * told where the row floats only when the finger moved or the axis scrolled under it, and the scroller is measured once
 * for the whole carry, not at every frame.
 */
import { act, renderHook } from "@testing-library/react";
import type { PointerEvent } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { useRowDrag } from "~/entities/plan-item/index.ts";

const FRAMES = 120;

describe("app.perf.02: a row carried and held still", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  test("app.perf.02: a row held still for two seconds is told to the screen once, and the scroller is measured once", () => {
    const scroller = document.createElement("div");
    scroller.dataset.slot = "day-scroll";
    const measured = vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 400,
      top: 0,
      bottom: 800,
    } as DOMRect);
    document.body.append(scroller);
    const queue: Array<FrameRequestCallback> = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
      queue.push(callback),
    );
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    const floats = vi.fn();
    const { result } = renderHook(() => useRowDrag<string>({ onFloat: floats, onDrop: vi.fn() }));

    act(() => {
      result.current.grip("row").onPointerDown({
        stopPropagation: () => undefined,
        pointerType: "touch",
        pointerId: 1,
        button: 0,
        clientX: 200,
        clientY: 300,
      } as unknown as PointerEvent<HTMLElement>);
    });
    // the finger is held still: the frames go by
    for (let frame = 0; frame < FRAMES; frame += 1) {
      const next = queue.shift();
      if (next === undefined) break;
      act(() => next(frame * 16));
    }
    expect(floats.mock.calls.length).toBeLessThanOrEqual(1);
    expect(measured.mock.calls.length).toBeLessThanOrEqual(2);

    // the finger moves: the next frame tells the screen where
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event("pointermove"), { pointerId: 1, clientX: 210, clientY: 320 }),
      );
    });
    const before = floats.mock.calls.length;
    const next = queue.shift();
    act(() => next?.(FRAMES * 16));
    expect(floats.mock.calls.length).toBe(before + 1);
    expect(floats).toHaveBeenLastCalledWith({ item: "row", point: { x: 210, y: 320 } });
  });
});
