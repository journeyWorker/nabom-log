// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { openApp, screen, serverIs, settle, useApp, waitFor } from "./support/dom.tsx";

useApp();

describe("app.empty.01: the album of an account that has begun nothing", () => {
  test("app.empty.01: it says what gathers there in one line and gives the first thing to do, which opens today's look back", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/album");
    expect(await screen.findByText(m.growth_album_empty())).toBeTruthy();
    expect(screen.queryByText(m.growth_moments_none())).toBeNull();
    await user.click(screen.getByRole("button", { name: m.growth_album_start() }));
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${todayOf()}/review`));
  });
});

describe("app.empty.02: the growth tab of an account that has begun nothing", () => {
  test("app.empty.02: this month says what gathers there and gives one way to begin; another month has none of it", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/growth");
    expect(await screen.findByText(m.growth_empty())).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.calendar_add_today() }));
    await waitFor(() => expect(window.location.pathname).toBe("/day"));
    // another month of the same account has no card and no start
    await openApp("/growth?m=2026-03");
    await screen.findByRole("heading", { level: 1 });
    await settle(500);
    expect(screen.queryByText(m.growth_empty())).toBeNull();
    expect(screen.queryByRole("button", { name: m.calendar_add_today() })).toBeNull();
  });
});
