// @vitest-environment jsdom
/**
 * 성장 & 사진첩 reads the month's counts, the routines, the emotions, the plans and the days worth looking back on. On a
 * server that takes 200ms for each answer, they must be asked together: the frames stay for one answer's time, not for
 * the sum of them.
 */
import { describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { openApp, screen, serverTakesTime, settle, useApp, waitFor } from "./support/dom.tsx";

useApp();

const ANSWER = 200;

describe("성장 & 사진첩 opened on a server that takes 200ms for each answer", () => {
  test("every read of the tab is asked in the first moment, none waits for another", async () => {
    const asked: Array<{ at: number; what: string }> = [];
    const real = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = new URL(
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
        location.origin,
      );
      asked.push({ at: performance.now(), what: `${init?.method ?? "GET"} ${url.pathname}` });
      return real(input, init);
    });
    serverTakesTime(ANSWER);
    const opened = performance.now();
    await openApp(`/growth?m=${monthOf(todayOf())}`);
    await screen.findByText(m.growth_card_plans());
    await waitFor(
      () => {
        expect(document.querySelector("[aria-busy=true]")).toBeNull();
        expect(document.querySelector("[data-slot=skeleton]:not(.invisible)")).toBeNull();
      },
      { timeout: 6000, interval: 5 },
    );
    const framesGone = performance.now() - opened;
    await settle(300);

    const reads = asked.filter((each) => /\/v1\//.test(each.what));
    const firstRead = Math.min(...reads.map((each) => each.at));
    const report = reads
      .map((each) => `${Math.round(each.at - firstRead)}ms ${each.what}`)
      .join("\n");
    // the person's own read comes first (it decides who is signed in); every read of the tab leaves right after it answers
    const afterViewer = reads.filter((each) => !/whoami/.test(each.what));
    const spread =
      Math.max(...afterViewer.map((each) => each.at)) -
      Math.min(...afterViewer.map((each) => each.at));
    expect(spread, `${report}\nframes gone after ${Math.round(framesGone)}ms`).toBeLessThan(
      ANSWER / 2,
    );
  });
});
