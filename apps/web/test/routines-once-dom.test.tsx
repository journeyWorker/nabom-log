// @vitest-environment jsdom
/**
 * Review J-1 (ds-base, round 1): 루틴 관리 showed the routines and the rests twice and the title 쉬기 over a row. The
 * rows were the ones the device kept from the last open (other ids: the server was seeded again), then the server's:
 * every row of the list changed its key at once, so each row of the old list stayed on the page, folding shut, beside
 * the new one. A list is on the page once; what replaces it all is not folded away beside it.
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

const rows = (): number => document.querySelectorAll("main li").length;

describe("app.design.14: 루틴 관리 lists each routine and each rest once", () => {
  test("app.design.14: the routines and the rests are each on the page once", async () => {
    await openApp("/routines");
    await screen.findByRole("heading", { name: m.routine_rest(), level: 2 });
    await settle(300);
    const lines = [...document.querySelectorAll("main li")].map((row) => row.textContent);
    expect(lines.length).toBeGreaterThan(0);
    expect(new Set(lines).size).toBe(lines.length);
  });

  test("app.design.14: the rows the device kept, replaced by the server's with other ids, are never on the page beside them", async () => {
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
