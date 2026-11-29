/** The router puts no scroll back on the calendar tab, and nothing of the router's inside is in the calendar (arch-23). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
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

  test("app.calendar.34: the router is told so by its option, not by a listener on its inside that rewrites an attribute of the scroller", () => {
    const src = join(__dirname, "../src");
    const hook = readFileSync(join(src, "widgets/day-calendar/model/use-month-scroll.ts"), "utf8");
    const view = readFileSync(join(src, "widgets/day-calendar/ui/day-calendar.tsx"), "utf8");
    for (const text of [hook, view]) {
      expect(text).not.toContain("onBeforeLoad");
      expect(text).not.toContain("data-scroll-restoration-id");
      expect(text).not.toContain("useRouter");
    }
    expect(readFileSync(join(src, "app/router.tsx"), "utf8")).toContain(
      "scrollRestoration: restoresScroll",
    );
  });
});
