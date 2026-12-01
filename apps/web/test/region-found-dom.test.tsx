// @vitest-environment jsdom
/**
 * What a reader hears while finding the place of the weather (QA P3-2 of the 2026.12.01-1 release): the words typed
 * say how many places they leave, in the search's one live region, which is there before anything is typed and is not
 * drawn; words that leave none say so on the screen, in the same region.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, screen, serverIs, useApp, waitFor } from "./support/dom.tsx";

useApp();

describe("동네 찾기 as a reader hears it", () => {
  test("마포 is said as 동네 1개를 찾았어요 without being drawn, and words that name nothing as 찾는 동네가 없어요", async () => {
    serverIs();
    const { user } = await openApp("/settings/weather/region");
    const field = await screen.findByRole("combobox", { name: m.weather_region_search() });
    const region = document.querySelector<HTMLElement>("[data-slot=command-status]");
    if (region === null) throw new Error("the search has no live region before anything is typed");
    expect(region.getAttribute("role")).toBe("status");
    expect(region.textContent).toBe("");
    await user.type(field, "마포");
    await waitFor(() => expect(region.textContent).toBe(m.weather_region_found({ count: 1 })));
    expect(screen.getAllByRole("option")).toHaveLength(1);
    // said, not drawn: nothing in the list moves for it
    expect(region.classList.contains("sr-only")).toBe(true);
    await user.clear(field);
    await user.type(field, "없는동네");
    await waitFor(() => expect(region.textContent).toBe(m.weather_region_none()));
    expect(region.classList.contains("sr-only")).toBe(false);
  });
});
