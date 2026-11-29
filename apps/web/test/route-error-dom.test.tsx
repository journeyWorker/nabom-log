// @vitest-environment jsdom
/**
 * A screen that throws as it is drawn (the architecture audit's arch-15): the person reads one calm sentence in the
 * app's own words with a way to try again and a way home, not the router's English error and the message of the
 * exception. The tab bar stays where it is, so the other tabs are one press away too.
 */
import { describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, screen, theDay, useApp, waitFor } from "./support/dom.tsx";

useApp();

vi.mock("~/pages/growth/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  GrowthPage: () => {
    throw new Error("secret internals of the growth page");
  },
}));

describe("app.offline.43: a screen that throws as it is drawn", () => {
  test("app.offline.43: it says what happened in the app's words with 다시 시도 and a way home, and none of the exception's own", async () => {
    const { user } = await openApp("/growth");
    expect(await screen.findByText(m.errors_render_title())).toBeTruthy();
    expect(screen.getByText(m.errors_render_detail())).toBeTruthy();
    expect(document.body.textContent).not.toContain("secret internals");
    expect(screen.getByRole("button", { name: m.common_retry() })).toBeTruthy();
    await user.click(screen.getByRole("link", { name: m.errors_render_home() }));
    await waitFor(() => expect(screen.queryByText(m.errors_render_title())).toBeNull());
    expect(await theDay()).toBeTruthy();
  });
});
