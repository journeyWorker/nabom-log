// @vitest-environment jsdom
/**
 * The day's first read (C-1, D40): the band of what has no time and the axis are seen together, once the day's plans and
 * its routines are read. The critic saw the axis put lower a second after the day opened, when the rows came in over it.
 */
import { http } from "msw";
import { expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, screen, serverUses, useApp, waitFor } from "./support/dom.tsx";
import { daysOpenAsTimetable } from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

const dayScroll = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("[data-slot=day-scroll]");

test("while the routines are still read the band and the axis are not seen, and they are seen together once they are", async () => {
  // the routines are answered when the test says so: the plans come first, whatever the machine's load
  const routines = Promise.withResolvers<void>();
  serverUses(
    http.all("*/v1/routines", async ({ request }) => {
      if (request.method === "QUERY") await routines.promise;
      return undefined;
    }),
  );
  await openApp("/day");
  // the plans are read: the rows are in the band, under a place that is not seen yet
  await waitFor(() => expect(dayScroll()?.querySelector("[data-slot=band-rows] li")).toBeTruthy(), {
    timeout: 4000,
  });
  expect(dayScroll()?.className).toContain("invisible");
  expect(dayScroll()?.getAttribute("aria-busy")).toBe("true");
  // the routines come: the band, its routine line and the axis are seen at once, where they were laid out
  routines.resolve();
  await waitFor(() => expect(dayScroll()?.className).not.toContain("invisible"), {
    timeout: 4000,
  });
  expect(dayScroll()?.getAttribute("aria-busy")).toBe("false");
  expect(screen.getByRole("button", { name: m.routine_section() })).toBeDefined();
});
