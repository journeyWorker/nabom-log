import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { edgeScroll } from "~/entities/plan-item/model/edge-scroll.ts";

const title =
  "끌고 가는 것이 축의 가장자리에서 잠깐 머물러야 스크롤되고 한 번 머묾에 한 시간만 가며 떼면 멈춘다";

const scrollerOf = (): HTMLElement =>
  ({
    scrollTop: 0,
    getBoundingClientRect: () => ({ top: 0, bottom: 400 }),
  }) as unknown as HTMLElement;

describe(`app.place.11: ${title}`, () => {
  afterEach(() => vi.restoreAllMocks());

  test(`app.place.11: ${title}`, () => {
    let now = 1_000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const scroller = scrollerOf();
    const step = edgeScroll();
    const at = (ms: number, y: number | undefined): boolean => {
      now += ms;
      return step(scroller, y);
    };
    // a finger that has only just reached the bottom edge moves nothing
    expect(at(16, 399)).toBe(false);
    expect(at(100, 399)).toBe(false);
    expect(scroller.scrollTop).toBe(0);
    // after it has stayed a moment the axis goes, at 240px a second
    at(250, 399);
    expect(at(16, 399)).toBe(true);
    expect(scroller.scrollTop).toBeLessThanOrEqual(20);
    // however long the finger stays, one stay is one hour of the axis (56px) and no more
    for (let frame = 0; frame < 600; frame += 1) at(16, 399);
    expect(scroller.scrollTop).toBeCloseTo(56, 5);
    // a finger that leaves the edge stops it, and the next stay waits again and gives one more hour
    expect(at(16, 200)).toBe(false);
    expect(at(16, 399)).toBe(false);
    for (let frame = 0; frame < 600; frame += 1) at(16, 399);
    expect(scroller.scrollTop).toBeCloseTo(112, 5);
    // a finger off the scroller is no stay at its edge
    expect(at(16, undefined)).toBe(false);
    expect(at(400, 399)).toBe(false);
    // at the top edge it goes up, the same way
    at(16, 10);
    for (let frame = 0; frame < 600; frame += 1) at(16, 10);
    expect(scroller.scrollTop).toBeCloseTo(56, 5);
  });
});
