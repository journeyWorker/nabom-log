// @vitest-environment jsdom
/**
 * While a replaced list crossfades, only the incoming list remains in the layout and available for interaction.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  keptReadsAreOld,
  openApp,
  screen,
  serverIs,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  waitUntilSaved,
} from "./support/dom.tsx";

useApp();

const rows = (): number => document.querySelectorAll("main li:not([inert], [inert] *)").length;

describe("app.design.14: 루틴 관리 lists each routine and each rest once", () => {
  test("app.design.14: the routines and the rests are each on the page once", async () => {
    await openApp("/routines");
    await screen.findByRole("heading", { name: m.routine_rest(), level: 2 });
    await settle(300);
    const lines = [...document.querySelectorAll("main li")].map((row) => row.textContent);
    expect(lines.length).toBeGreaterThan(0);
    expect(new Set(lines).size).toBe(lines.length);
  });

  test("app.design.14: a server replacement never duplicates the interactive rows", async () => {
    await openApp("/routines");
    await screen.findByRole("heading", { name: m.routine_rest(), level: 2 });
    const listed = rows();
    await waitUntilSaved("routines");
    window.dispatchEvent(new Event("pagehide"));
    await keptReadsAreOld();
    // the server is seeded again: the same routines and rests under other ids, and slow to answer
    serverIs();
    serverTakesTime(600);

    await openApp("/routines");
    let most = rows();
    const watch = new MutationObserver(() => {
      most = Math.max(most, rows());
    });
    watch.observe(document, { childList: true, subtree: true, attributes: true });
    await waitFor(() => expect(rows()).toBe(listed));
    await settle(2500);
    watch.disconnect();
    expect(rows()).toBe(listed);
    expect(most).toBe(listed);
  });
});
