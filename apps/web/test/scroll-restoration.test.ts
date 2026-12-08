/** The router leaves the calendar's scroll position alone. */
import { describe, expect, test } from "vite-plus/test";
import { restoresScroll } from "~/app/scroll-restoration.ts";

const at = (pathname: string) => ({ location: { pathname } });

describe("app.calendar.34: the router leaves the calendar's scroll alone", () => {
  test("app.calendar.34: no scroll is put back on the calendar tab and every other screen has its scroll put back", () => {
    expect(restoresScroll(at("/calendar"))).toBe(false);
    for (const path of [
      "/",
      "/day",
      "/day/2026-11-29",
      "/someday",
      "/growth",
      "/album",
      "/settings",
    ])
      expect(restoresScroll(at(path))).toBe(true);
  });
});
