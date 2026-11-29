import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { edgeScroll } from "~/entities/plan-item/model/edge-scroll.ts";

const title =
  "끌고 가는 것이 축의 가장자리에서 잠깐 머물러야 스크롤되고 가장 빨라도 초당 240px을 넘지 않아 오후 11시까지 쓸려 가지 않는다";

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
    const at = (ms: number, y: number): boolean => {
      now += ms;
      return step(scroller, y);
    };
    // a finger that has only just reached the bottom edge moves nothing
    expect(at(16, 399)).toBe(false);
    expect(at(100, 399)).toBe(false);
    expect(scroller.scrollTop).toBe(0);
    // after it has stayed a moment the axis goes, never faster than 240px a second
    at(250, 399);
    expect(at(16, 399)).toBe(true);
    const before = scroller.scrollTop;
    for (let frame = 0; frame < 60; frame += 1) at(16, 399);
    expect(scroller.scrollTop - before).toBeLessThanOrEqual((240 * 60 * 16) / 1000 + 4);
    // a second of the finger at the edge cannot sweep the 1,344px of the day
    expect(scroller.scrollTop).toBeLessThan(400);
    // a finger away from the edge stands still, and has to dwell again at the next one
    const stood = scroller.scrollTop;
    expect(at(16, 200)).toBe(false);
    expect(scroller.scrollTop).toBe(stood);
    expect(at(16, 399)).toBe(false);
  });
});
