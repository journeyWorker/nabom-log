/**
 * The app's two heads in a real browser: the page of `appbar-probe/` built with the app's own style sheet (`vp build`, a
 * second long at most), served as the app is, and opened in a Chrome of its own (`browser.ts`) at the size of a phone.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser, type Tab } from "./browser.ts";
import { serveBuild } from "./static-server.ts";

const web = new URL("../../", import.meta.url);
const BUILT_PAGE = "test/support/appbar-probe/index.html";

export interface AppBarLab {
  /** `tab`: the head of a screen that opens from a tab (the month, with the tab bar); `page`: an entered screen (`PageShell`); `tight`: the calendar's head of another year, with all its controls; `month`: the same head in this year (the name is short); `day`: the day's page, the way back and a whole date; `tabs`: the shell's tab bar or side navigation (`Navigation`) with the lit tab chosen by the test; `segmented`: a `Segmented` of three; `summary`: the day's line of numbers. `overlays`: a sheet, a long sheet, a question and the toasts over a few rows (`appbar-probe/overlays.tsx`). `form` and `form5`: a form with a `SaveSlot` (a flex column of `gap-4` and `gap-5`) and a line under it, no head. `width`: the phone's width (390 by default). Returns when the head is drawn (a form: its form). */
  readonly open: (
    screen:
      | "tab"
      | "page"
      | "tight"
      | "month"
      | "day"
      | "form"
      | "form5"
      | "tabs"
      | "segmented"
      | "summary"
      | "overlays"
      | "shell"
      | "stage3"
      | "alerts",
    width?: number,
    /** The page is asked for reduced motion from its first script (a device has the setting on when the app opens). */
    reduced?: boolean,
  ) => Promise<Tab>;
  readonly quit: () => Promise<void>;
}

/** Resolves when `condition` (a JavaScript expression of the page) is true: it is asked again at each frame, not after a time. */
export const untilTrue = (tab: Tab, condition: string): Promise<boolean> =>
  tab.evaluate<boolean>(
    `new Promise((resolve) => { const ask = () => (${condition}) ? resolve(true) : requestAnimationFrame(ask); ask(); })`,
  );

/** What stands on the page when a screen is drawn (the app bar's slot when it is not named). */
const READY: Readonly<Record<string, string>> = {
  form: "[data-form]",
  form5: "[data-form]",
  tabs: "nav",
  segmented: "[role=radiogroup]",
  summary: "[data-line]",
  overlays: "[data-overlays]",
  shell: "[data-shell]",
  stage3: "[data-stage3]",
  alerts: "[data-alerts]",
};

export const openAppBarLab = async (): Promise<AppBarLab> => {
  const dist = mkdtempSync(join(tmpdir(), "nabom-appbar-"));
  const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
  execFileSync(
    vp,
    [
      "build",
      "--config",
      "test/support/appbar-probe/vite.config.ts",
      "--outDir",
      dist,
      "--emptyOutDir",
    ],
    { cwd: fileURLToPath(web), stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } },
  );
  // the server's own answer to a path that is no file (the favicon the browser asks for) is the page at the root
  copyFileSync(join(dist, BUILT_PAGE), join(dist, "index.html"));
  const serving = await serveBuild(dist);
  const browser = await launchBrowser();
  const tabs: Array<Tab> = [];
  return {
    open: async (screen, width = 390, reduced = false) => {
      const tab = await browser.newTab();
      tabs.push(tab);
      await tab.viewport(width, 360);
      if (reduced) await tab.media({ reduceMotion: true });
      // `MOTION_CPU=4`: the page runs on a main thread four times slower, as on a loaded runner
      if (process.env["MOTION_CPU"] !== undefined)
        await tab.throttleCpu(Number(process.env["MOTION_CPU"]));
      await tab.goto(`${serving.origin}/?screen=${screen}`);
      await untilTrue(
        tab,
        `document.querySelector('${READY[screen] ?? "[data-slot=app-bar]"}') !== null`,
      );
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
