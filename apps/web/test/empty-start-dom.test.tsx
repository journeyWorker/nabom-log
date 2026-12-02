// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { openApp, screen, serverIs, useApp, waitFor } from "./support/dom.tsx";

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
  test("app.empty.02: this month says what gathers there and gives one way to begin; another month says the same and its way is this month", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/growth");
    expect(await screen.findByText(m.growth_empty())).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.calendar_add_today() }));
    await waitFor(() => expect(window.location.pathname).toBe("/day"));
    // another month of the same account is not left blank (J-2 of the design review of 2026.12.02-7): the same line, and this month
    const other = await openApp("/growth?m=2026-03");
    expect(await screen.findByText(m.growth_empty())).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.calendar_add_today() })).toBeNull();
    await other.user.click(screen.getByRole("button", { name: m.growth_this_month() }));
    await waitFor(() => expect(window.location.search).not.toContain("m=2026-03"));
    expect(window.location.pathname).toBe("/growth");
  });
});

describe("app.empty.03: 이번 달 보기 takes the focus to the month it opens", () => {
  test("app.empty.03: after 이번 달 보기 the focus is on the head's name of this month, not on the page (C-17 of the design review of 2026.12.02-7)", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/growth?m=2026-03");
    await user.click(await screen.findByRole("button", { name: m.growth_this_month() }));
    await waitFor(() => expect(window.location.search).not.toContain("m=2026-03"));
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
  });
});
