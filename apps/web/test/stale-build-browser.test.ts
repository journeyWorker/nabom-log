import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { launchBrowser, type Tab } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

/**
 * The page of an older build opened after a deploy (C-26 of the design review of 2026.12.02-7, round 3): the page names
 * files the server does not have any more, and the server answers those names with the app's page, as the deployed one
 * does (`not_found_handling: single-page-application`), so the app's first script does not run. The page is read again
 * once, and the newer build opens; when the newer page cannot be had either, the page says it could not load and offers
 * `다시 시도`, and is not read again by itself. A real Chrome over the build, made here in a folder of the temporary directory.
 */
const web = new URL("../", import.meta.url);
let dist = "";
const BUILD_MS = 180_000;
beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), "nabom-dist-"));
  const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
  execFileSync(vp, ["build", "--outDir", dist, "--emptyOutDir"], {
    cwd: fileURLToPath(web),
    stdio: "pipe",
    env: { ...process.env, NODE_ENV: "production" },
    timeout: BUILD_MS - 10_000,
  });
}, BUILD_MS);
afterAll(() => {
  if (dist !== "") rmSync(dist, { recursive: true, force: true });
});

/** The page of the build before: the same page, its files under names this build does not have. */
const olderPage = (): string =>
  readFileSync(join(dist, "index.html"), "utf8").replaceAll("/assets/", "/assets/gone-");

/**
 * A server of the newer build whose page is the older one for the first `older` times the page is opened (a navigation:
 * the worker's own copy of the page is the newer one); it counts the opens.
 */
const serveAfterDeploy = async (older: number) => {
  let asked = 0;
  const server = await serveBuild(dist, 0, (request, response) => {
    if (request.headers["sec-fetch-mode"] !== "navigate") return false;
    asked += 1;
    // as the deployed server answers the page: `text/html` with no charset, so the page's own `<meta charset>` says it
    response.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-cache" });
    response.end(asked <= older ? olderPage() : readFileSync(join(dist, "index.html")));
    return true;
  });
  return { server, asked: () => asked };
};

/** A real browser's clock, on purpose: the page is read again in the browser's own time; what is waited for is the condition. */
const until = async (tab: Tab, condition: string, what: string): Promise<void> => {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await tab.evaluate<boolean>(condition).catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`the page never showed: ${what}`);
};

const SAYS_FAILED = `document.body.textContent.includes(${JSON.stringify(m.errors_load_title())}) && [...document.querySelectorAll("button")].some((button) => button.textContent.trim() === ${JSON.stringify(m.common_retry())})`;
const APP_DRAWN = `(document.getElementById("root")?.childElementCount ?? 0) > 0 && !(${SAYS_FAILED})`;

describe("app.pwa.19: the page of an older build after a deploy", () => {
  test("app.pwa.19: the build's page says its charset in its first 1024 bytes, and its guard stands before its first script", () => {
    // a browser looks for the charset in the first 1024 bytes only (HTML §4.2.5.5); the server's header has none (review arch-036-01)
    const page = readFileSync(join(dist, "index.html"));
    const charset = page.indexOf('<meta charset="UTF-8"');
    expect(charset).toBeGreaterThanOrEqual(0);
    expect(charset).toBeLessThan(1024 - '<meta charset="UTF-8" />'.length);
    const text = page.toString("utf8");
    expect(text.indexOf("bootGuard")).toBeGreaterThan(-1);
    expect(text.indexOf("bootGuard")).toBeLessThan(text.indexOf('<script type="module"'));
  });

  test("app.pwa.19: the page whose first files are gone is read again once and the newer build opens", async () => {
    const { server, asked } = await serveAfterDeploy(1);
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/`);
      await until(tab, APP_DRAWN, "the newer build drawn");
      expect(asked()).toBe(2);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);

  test("app.pwa.19: when the page read again is still the older one, it says it could not load and offers 다시 시도, and is not read again by itself", async () => {
    const { server, asked } = await serveAfterDeploy(Number.POSITIVE_INFINITY);
    const browser = await launchBrowser();
    try {
      const tab = await browser.newTab();
      await tab.goto(`${server.origin}/`);
      await until(tab, SAYS_FAILED, "못 불러왔어요 and 다시 시도");
      const shown = asked();
      expect(shown).toBe(2);
      // the page stays as it is: no event says a reload did not come, so the browser's own time is given to it (three seconds)
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      expect(asked()).toBe(shown);
      // 다시 시도 reads the page again (the server still has only the older one): the same words, and once more only
      await tab.evaluate(
        `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(m.common_retry())}).click()`,
      );
      const deadline = Date.now() + 20_000;
      while (asked() === shown && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 100));
      await until(tab, SAYS_FAILED, "still the older page: the same words");
      expect(asked()).toBe(shown + 1);
    } finally {
      await browser.quit();
      await server.stop();
    }
  }, 60_000);
});
