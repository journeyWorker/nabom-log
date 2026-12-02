/** How many routine dots a tile draws (app.calendar.27, app.calendar.28): the ones that fit its width, `+N` for the rest. */
import { describe, expect, test } from "vite-plus/test";
import { awayText } from "~/features/upcoming-days/index.ts";
import { dotsThatFit } from "~/widgets/day-calendar/ui/cell-places.tsx";

describe("app.calendar.27: the routine dots that fit the tile", () => {
  test("app.calendar.27: all of them when they fit, and when they do not the room of +N개 is kept", () => {
    // a 47px line holds three dots of 12px and their gaps; four do not, so one dot and the +N개 (30px)
    expect(dotsThatFit(3, 47)).toBe(3);
    expect(dotsThatFit(4, 47)).toBe(1);
    expect(dotsThatFit(6, 47)).toBe(1);
    // a wide tile holds them all, and an unmeasured one (width 0) draws them all
    expect(dotsThatFit(6, 96)).toBe(6);
    expect(dotsThatFit(6, 0)).toBe(6);
    // never a negative count
    expect(dotsThatFit(5, 10)).toBe(0);
  });

  test("app.calendar.27: what is drawn and what is +N are every dot between them, never more than the line is wide", () => {
    for (const width of [30, 44, 47, 51, 70, 96])
      for (const total of [1, 2, 3, 4, 5, 6, 9]) {
        const fit = dotsThatFit(total, width);
        expect(fit).toBeLessThanOrEqual(total);
        expect(fit * 13 - 1).toBeLessThanOrEqual(Math.max(width, 0));
      }
  });
});

describe("app.calendar.28: the button and the list say a day's distance alike", () => {
  test("app.calendar.28: today, tomorrow, then D-n, from the one function", () => {
    expect(awayText(0)).toBe("오늘");
    expect(awayText(1)).toBe("내일");
    expect(awayText(2)).toBe("D-2");
    expect(awayText(26)).toBe("D-26");
  });
});
