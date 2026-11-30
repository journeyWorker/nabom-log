// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, screen, useApp, waitFor } from "./support/dom.tsx";

useApp();

describe("app.not-found.01: the way back from a screen that is not there", () => {
  test("app.not-found.01: the button is named for the screen it opens, the day", async () => {
    const { user } = await openApp("/nonexistent-page-xyz");
    expect(await screen.findByText(m.errors_not_found_title())).toBeTruthy();
    const back = screen.getByRole("link", { name: m.common_tab_day() });
    await user.click(back);
    await waitFor(() => expect(window.location.pathname).toBe("/day"));
  });
});
