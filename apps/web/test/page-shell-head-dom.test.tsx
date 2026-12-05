// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { device, openApp, screen, settle, useApp, waitFor } from "./support/dom.tsx";
import { watchPlace } from "./support/flicker.ts";

useApp();

/** The head of the screen of its own (`PageShell`): the row with the way back and the name. */
const headOf = (): HTMLElement => {
  const head = screen
    .getByRole("heading", { level: 1, name: m.tokens_form_title() })
    .closest("header");
  if (head === null) throw new Error("the page has no head");
  return head;
};

/** Every element from `element` up to the page's own layer (the screen that is fixed over the app) carries no movement. */
const moved = (element: HTMLElement): boolean => {
  for (let node: HTMLElement | null = element; node !== null; node = node.parentElement) {
    if (node.matches("[data-scroll-restoration-id='page']")) return node.style.transform !== "";
    if (node.style.transform !== "" && node.style.transform !== "none") return true;
  }
  return false;
};

const bodyOf = (head: HTMLElement): HTMLElement => {
  const body = head.nextElementSibling;
  if (!(body instanceof HTMLElement)) throw new Error("the page has no body");
  return body;
};

describe("a screen of its own opens and closes: the head is where it always is, the body moves", () => {
  test("coming in: the paper, the head and its back button are still while the body is on its way from the right", async () => {
    const frames = watchPlace(
      () => document.querySelector("[data-scroll-restoration-id='page'] header"),
      (head) => `${moved(head as HTMLElement)}:${bodyOf(head as HTMLElement).style.transform}`,
    );
    await openApp("/settings/tokens/new", { frame: true });
    // the body has not arrived yet: it is carried off to the right ...
    await waitFor(() =>
      expect(frames.looks()).toContainEqual(expect.stringContaining("translateX")),
    );
    // ... and the head, with the paper it stands on, is not
    expect(frames.looks().some((frame) => frame?.startsWith("true:"))).toBe(false);
    await settle(500);
    const head = headOf();
    expect(moved(head)).toBe(false);
    expect(bodyOf(head).style.transform).not.toContain("translateX(100vw)");
  });

  test("going out: the head stays while the body goes to the right, then the screen is gone", async () => {
    const { user } = await openApp("/settings/tokens/new");
    await waitFor(headOf);
    await settle(500);
    const head = headOf();
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await waitFor(() => expect(bodyOf(head).style.transform).toContain("translateX"));
    expect(moved(head)).toBe(false);
    await waitFor(() => expect(window.location.pathname).not.toBe("/settings/tokens/new"));
  });

  test("with reduced motion nothing moves at all: the body is there at once", async () => {
    device.reduceMotion(true);
    await openApp("/settings/tokens/new");
    const head = await waitFor(headOf);
    expect(moved(head)).toBe(false);
    expect(bodyOf(head).style.transform).not.toContain("translateX");
  });
});
