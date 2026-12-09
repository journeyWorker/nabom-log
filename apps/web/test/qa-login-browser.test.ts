import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { untilTrue } from "./support/appbar-lab.ts";
import { launchBrowser, type Browser } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

const web = fileURLToPath(new URL("../", import.meta.url));
let dist = "";
let browser: Browser | undefined;
beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), "qa-login-browser-"));
  execFileSync(
    join(web, "../../node_modules/.bin/vp"),
    ["build", "--outDir", dist, "--emptyOutDir"],
    { cwd: web, env: { ...process.env, NODE_ENV: "production", VITE_QA_LOGIN: "1" } },
  );
  browser = await launchBrowser();
}, 90_000);
afterAll(async () => {
  await browser?.quit();
  if (dist !== "") rmSync(dist, { recursive: true, force: true });
});

const INPUT = 'document.querySelector("input[name=run]")';
const SECTION = `${INPUT}.closest("section")`;
const HELP = `document.getElementById(${INPUT}.getAttribute("aria-describedby"))`;
const BUTTON = `${SECTION}.querySelector("button")`;

interface Layout {
  readonly top: ReadonlyArray<number>;
  readonly reserved: number;
  readonly lines: number;
  readonly fits: boolean;
}

const READ_LAYOUT = `(() => {
  const help = ${HELP};
  const slot = help.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(help);
  const lines = [...range.getClientRects()];
  const controls = [document.querySelector("main h1"), document.querySelector("main button"), ${INPUT}, ...${SECTION}.querySelectorAll("button")];
  return {
    top: controls.map((element) => element.getBoundingClientRect().top + scrollY),
    reserved: slot.height,
    lines: lines.length,
    fits: lines.every((line) => line.bottom <= slot.bottom && line.right <= slot.right),
  };
})()`;

test.each([
  [404, "QA_PERSONA_NOT_FOUND", "시드한 계정이 없어요. run id를 확인해 주세요."],
  [409, "QA_PERSONA_NOT_READY", "시드가 끝나지 않았어요. 완료 후 다시 눌러 주세요."],
  [404, "QA_PERSONA_NOT_SELECTED", "고르지 않은 계정이에요. 다른 계정을 골라 주세요."],
  [409, "QA_PERSONA_FAILED", "시드를 마치지 못했어요. 새 run id로 시작해 주세요."],
] as const)(
  "account.qa-run.04 — on a narrow screen, %i %s fits without moving controls",
  async (status, code, message) => {
    if (browser === undefined) throw new Error("the browser did not start");
    const release = Promise.withResolvers<void>();
    const server = await serveBuild(dist, 0, (request, response) => {
      if (request.url === "/v1/whoami") {
        response.writeHead(401, { "content-type": "application/json" });
        response.end('{"ok":false,"error":{"code":"AUTH_REQUIRED","message":"signed out"}}');
        return true;
      }
      if (request.url !== "/api/qa/login" || request.method !== "POST") return false;
      void release.promise.then(() => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: code }));
      });
      return true;
    });
    const tab = await browser.newTab();
    try {
      await tab.viewport(280, 730);
      await tab.goto(`${server.origin}/login`);
      await untilTrue(tab, `${INPUT} !== null`);
      await tab.evaluate("document.fonts.ready.then(() => true)");
      const blank = await tab.evaluate<Layout>(READ_LAYOUT);
      expect(blank.reserved).toBe(40);
      expect(await tab.evaluate(`${BUTTON}.disabled`)).toBe(true);

      await tab.evaluate(`${INPUT}.focus()`);
      await tab.type("qa-layout");
      await untilTrue(tab, `!${BUTTON}.disabled`);
      expect((await tab.evaluate<Layout>(READ_LAYOUT)).top).toEqual(blank.top);
      await tab.evaluate(`${BUTTON}.click()`);
      await untilTrue(
        tab,
        `[...${SECTION}.querySelectorAll("button")].every((button) => button.disabled)`,
      );
      const pending = await tab.evaluate<Layout>(READ_LAYOUT);
      expect(pending.reserved).toBe(40);
      expect(pending.top).toEqual(blank.top);

      release.resolve();
      await untilTrue(tab, `${HELP}.textContent === ${JSON.stringify(message)}`);
      const rejected = await tab.evaluate<Layout>(READ_LAYOUT);
      expect(rejected.reserved).toBe(40);
      expect(rejected.lines).toBeLessThanOrEqual(2);
      expect(rejected.fits).toBe(true);
      expect(rejected.top).toEqual(blank.top);
    } finally {
      release.resolve();
      await tab.close();
      await server.stop();
    }
  },
  30_000,
);
