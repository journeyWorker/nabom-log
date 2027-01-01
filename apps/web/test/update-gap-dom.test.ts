// @vitest-environment jsdom
/**
 * The page is not drawn again for an update twice in 30 seconds (D84), and the build that waits for that time to be over
 * is taken when it is, with nothing more happening on the page. And an install that was told as interrupted is not
 * watched any more.
 */
import { Duration } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { RELOAD_GAP, RELOADED_KEY } from "~/shared/pwa/boot-guard.ts";
import { aNewBuildIsReady, theBrowserHasANewBuild } from "./support/new-build.ts";

beforeEach(() => {
  // the page's update is one of the page: each test has a page of its own
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

/** The page was drawn again for an update `ago` ms ago. */
const drawnAgain = (ago: number): void =>
  sessionStorage.setItem(RELOADED_KEY, String(Date.now() - ago));

describe("app.pwa.12: a build that is ready just after the page was drawn again for the one before it", () => {
  test("app.pwa.12: it waits until 30 seconds are over, and is taken then by itself", async () => {
    drawnAgain(5000);
    const build = await aNewBuildIsReady();
    // the app is seen again and a finger is lifted in the meantime: it goes on waiting
    await vi.advanceTimersByTimeAsync(10_000);
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("pointerup"));
    await vi.advanceTimersByTimeAsync(Duration.toMillis(RELOAD_GAP) - 5000 - 10_000 - 1);
    expect(build.tookOver()).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(build.tookOver()).toBe(true);
  });

  test("app.pwa.14: the person asking for the app anew is not held: the build that waits is taken at once", async () => {
    drawnAgain(5000);
    const build = await aNewBuildIsReady();
    expect(build.tookOver()).toBe(false);
    // dynamic on purpose, as `aNewBuildIsReady`'s is
    const { openAnew } = await import("~/shared/pwa/auto-update.ts");
    openAnew();
    expect(build.tookOver()).toBe(true);
  });

  test("app.pwa.13: a person writing as the 30 seconds end is not cut: it is taken when the field is left", async () => {
    const field = document.body.appendChild(document.createElement("input"));
    drawnAgain(5000);
    const build = await aNewBuildIsReady();
    field.focus();
    await vi.advanceTimersByTimeAsync(Duration.toMillis(RELOAD_GAP));
    expect(build.tookOver()).toBe(false);

    field.blur();
    await vi.advanceTimersByTimeAsync(0);
    expect(build.tookOver()).toBe(true);
    field.remove();
  });

  test("app.pwa.12: a page drawn again longer ago, or at a time that is still to come on the device's clock, does not hold it", async () => {
    drawnAgain(Duration.toMillis(RELOAD_GAP));
    expect((await aNewBuildIsReady()).tookOver()).toBe(true);
    vi.resetModules();
    drawnAgain(-3_600_000);
    expect((await aNewBuildIsReady()).tookOver()).toBe(true);
  });

  test("app.pwa.14: the server turning the build away does not wait for a field to be left", async () => {
    vi.stubEnv("PROD", true);
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    const build = theBrowserHasANewBuild();
    // dynamic on purpose, as `aNewBuildIsReady`'s is: the page's own update is made anew with the page
    const { updateNow } = await import("~/shared/pwa/auto-update.ts");
    void updateNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(build.tookOver()).toBe(true);
    field.remove();
  });
});

describe("app.pwa.37: an install that was told as interrupted", () => {
  test("app.pwa.37: the files are not counted any more once it is told, nor for an install after it", async () => {
    const keys = vi.fn(async (): Promise<ReadonlyArray<string>> => []);
    vi.stubGlobal("caches", { keys });
    // dynamic on purpose: what was told is kept for one opening of the app
    const { watchInstall } = await import("~/shared/pwa/update-report.ts");
    const install = watchInstall();
    await vi.advanceTimersByTimeAsync(4000);
    expect(keys).toHaveBeenCalledTimes(3);

    install.interrupted();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(keys).toHaveBeenCalledTimes(3);
    install.ended();

    watchInstall();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(keys).toHaveBeenCalledTimes(3);
  });
});
