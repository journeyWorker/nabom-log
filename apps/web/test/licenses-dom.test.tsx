// @vitest-environment jsdom
import { act } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openApp, screen, serverDoes, useApp, waitFor, within } from "./support/dom.tsx";

useApp();

/** The settings, and the press on `오픈소스 라이선스`. */
const openList = async () => {
  const { user } = await openApp("/settings");
  const link = await screen.findByRole("link", { name: m.settings_licenses() });
  return { user, press: () => user.click(link) };
};

/** The line of the list under `name`. */
const lineOf = async (name: string): Promise<HTMLElement> => {
  const line = (await screen.findByText(name)).closest("button");
  if (line === null) throw new Error(`${name} is no line to press`);
  return line;
};

describe("app.licenses.01: from the settings to a licence's text and back to its line", () => {
  test("app.licenses.01: a line opens its source, its other packages and its text, and the phone's back closes them onto the line", async () => {
    const { user, press } = await openList();
    await press();
    const line = await lineOf("@radix-ui/primitive");
    expect(line.textContent).toContain("1.2.0 · MIT");
    expect(screen.queryByText("@radix-ui/react-slot")).toBeNull();
    // source copied into the app has no version
    expect((await lineOf("Avara UI")).textContent).toBe("Avara UIMIT");

    await user.click(line);
    const layer = await screen.findByRole("dialog", { name: "@radix-ui/primitive" });
    const source = "https://github.com/radix-ui/primitives";
    expect(
      within(layer)
        .getByRole("link", { name: m.settings_licenses_source_open({ url: source }) })
        .getAttribute("href"),
    ).toBe(source);
    expect(within(layer).getByText(/^Permission is hereby granted, .* conditions:$/)).toBeTruthy();
    await user.click(
      within(layer).getByRole("button", { name: m.settings_licenses_others({ count: 2 }) }),
    );
    expect(await within(layer).findByText("@radix-ui/react-slot")).toBeTruthy();

    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.pathname).toBe("/settings/licenses");
    await waitFor(() => expect(document.activeElement).toBe(line));
  });
});

describe("app.licenses.11: a text of more than the package", () => {
  test("app.licenses.11: a text that is the whole source repository's says so over it, and the others say nothing", async () => {
    const { user, press } = await openList();
    await press();
    await user.click(await lineOf("@posthog/browser-common"));
    const whole = await screen.findByRole("dialog", { name: "@posthog/browser-common" });
    const line = within(whole).getByText(m.settings_licenses_whole_repository());
    const [begins] = within(whole).getAllByText(/^Copyright 2020 Posthog/);
    expect(begins).toBeDefined();
    expect(
      line.compareDocumentPosition(begins as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // an entry with nothing said of it, as every entry of an older build's file is
    await user.click(await lineOf("Avara UI"));
    const own = await screen.findByRole("dialog", { name: "Avara UI" });
    expect(within(own).queryByText(m.settings_licenses_whole_repository())).toBeNull();
  });
});

describe("app.licenses.02: a list that could not be read", () => {
  test("app.licenses.02: with no connection the list says so, and 다시 시도 reads it once there is one", async () => {
    const { user, press } = await openList();
    serverDoes("offline");
    await press();
    expect(await screen.findByText(m.errors_load_title())).toBeTruthy();
    serverDoes("default");
    await user.click(screen.getByRole("button", { name: m.common_retry() }));
    expect(await lineOf("libheif")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(m.errors_load_title())).toBeNull());
  });
});
