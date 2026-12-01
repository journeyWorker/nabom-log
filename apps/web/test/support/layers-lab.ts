/**
 * The app's layers over a browser history (`layers-probe/`): the page built with the app's own style sheet (`vp
 * build`), served as the app is (any path is the page), and opened in a Chrome of its own (`browser.ts`).
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser, type Tab } from "./browser.ts";
import { serveBuild } from "./static-server.ts";

const web = new URL("../../", import.meta.url);

export interface LayersLab {
  /** A tab on the probe's first screen (`/`), then on `/layers` by a press, at 412 by 800: a screen with one screen before it. */
  readonly open: (width?: number) => Promise<Tab>;
  readonly quit: () => Promise<void>;
}

export const openLayersLab = async (): Promise<LayersLab> => {
  const dist = mkdtempSync(join(tmpdir(), "nabom-layers-"));
  const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
  execFileSync(
    vp,
    [
      "build",
      "--config",
      "test/support/layers-probe/vite.config.ts",
      "--outDir",
      dist,
      "--emptyOutDir",
    ],
    { cwd: fileURLToPath(web), stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } },
  );
  copyFileSync(join(dist, "test/support/layers-probe/index.html"), join(dist, "index.html"));
  const serving = await serveBuild(dist);
  const browser = await launchBrowser();
  const tabs: Array<Tab> = [];
  return {
    open: async (width = 412) => {
      const tab = await browser.newTab();
      tabs.push(tab);
      await tab.viewport(width, 800);
      await tab.goto(`${serving.origin}/`);
      return tab;
    },
    quit: async () => {
      for (const tab of tabs) await tab.close().catch(() => undefined);
      await browser.quit();
      await serving.stop();
      rmSync(dist, { recursive: true, force: true });
    },
  };
};
