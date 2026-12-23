import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite-plus";
import { VitePWA } from "vite-plugin-pwa";
import { parseColor } from "../../tools/arch-check/rules-tokens.ts";
import { buildId, posthogEnv } from "../../tools/lib/posthog-env.ts";
import {
  bootGuard,
  RELOAD_GAP_MS,
  RELOADED_KEY,
  STATUS_EVERY_MS,
  STATUS_PATH,
  STATUS_WAIT_MS,
  type BootColours,
  type BootGuard,
} from "./src/shared/pwa/boot-guard.ts";
import { thirdPartyNotices } from "./notices/plugin.ts";
import { NOTICES_FILE } from "./src/shared/pwa/notices-file.ts";
import { APP_SHEET } from "./src/shared/pwa/app-sheet.ts";

const require = createRequire(import.meta.url);

// what the page says to PostHog and about itself: public values, put into the bundle by the build (docs/agents/telemetry.md)
const posthog = posthogEnv();

/** The mock service worker file is served by the dev server only; it is never copied into the build. */
const mockWorker = (): Plugin => ({
  name: "nabom-mock-worker",
  apply: "serve",
  configureServer(server) {
    const file = require.resolve("msw/mockServiceWorker.js");
    server.middlewares.use("/mockServiceWorker.js", (_request, response) => {
      response.setHeader("Content-Type", "text/javascript");
      response.end(readFileSync(file));
    });
  },
});

/** What a build reads that must be there: a word or a role gone is the build's mistake, said where it is made. */
const needed = (found: string | undefined, what: string): string => {
  if (found === undefined) throw new Error(`the boot guard needs ${what}`);
  return found;
};

/** A word of the page that could not open, from the app's messages (the guard runs before the app's code). */
const word = (file: string, key: string): string =>
  needed(
    (
      JSON.parse(
        readFileSync(new URL(`./messages/ko/${file}.json`, import.meta.url), "utf8"),
      ) as Readonly<Record<string, string | undefined>>
    )[key],
    `the message ${key}`,
  );

/** The custom properties declared in one block of a token file (`:root`, `.dark`). */
const declared = (file: string, selector: string): ReadonlyMap<string, string> => {
  const css = readFileSync(new URL(`./src/app/styles/${file}.css`, import.meta.url), "utf8");
  const start = css.indexOf(`\n${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return new Map(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((found) => [
      found[1] ?? "",
      (found[2] ?? "").trim(),
    ]),
  );
};

/** A theme's roles, as the values the palette gives them (a role reads a step: `var(--stone-50)`). */
const rolesOf = (selector: ":root" | ".dark"): ((role: string) => string) => {
  const palette = declared("palette", ":root");
  const roles = declared("tokens", selector);
  return (role) => {
    const given = needed(roles.get(role), `the role --${role} in ${selector}`);
    const step = /^var\(--([\w-]+)\)$/.exec(given)?.[1];
    return step === undefined ? given : needed(palette.get(step), `the step --${step}`);
  };
};

/** The guard's roles in one theme. */
const colours = (selector: ":root" | ".dark"): BootColours => {
  const value = rolesOf(selector);
  return {
    background: value("background"),
    card: value("card"),
    "card-foreground": value("card-foreground"),
    border: value("border"),
  };
};

/** The page's charset: the first thing of its head, as a browser reads it in the first 1024 bytes only. */
const CHARSET = '<meta charset="UTF-8" />';

/**
 * The build's page reads itself again once when its first script is gone, and says so after (`boot-guard.ts`, D126).
 * The guard stands right after the charset, before every script of the head: in front of it the charset would be pushed
 * past the first 1024 bytes, and the deployed server's `text/html` says none (review arch-036-01).
 */
const guardBoot = (): Plugin => ({
  name: "nabom-boot-guard",
  apply: "build",
  transformIndexHtml: (html) => {
    const guard: BootGuard = {
      key: RELOADED_KEY,
      sheet: APP_SHEET,
      gap: RELOAD_GAP_MS,
      title: word("errors", "errors_boot_title"),
      detail: word("errors", "errors_boot_detail"),
      retry: word("common", "common_retry"),
      waiting: word("errors", "errors_boot_waiting"),
      status: STATUS_PATH,
      statusWait: STATUS_WAIT_MS,
      statusEvery: STATUS_EVERY_MS,
      light: colours(":root"),
      dark: colours(".dark"),
    };
    if (!html.includes(CHARSET)) throw new Error(`the boot guard needs the page's ${CHARSET}`);
    // a function, so that no `$` of the guard's text is read as a pattern of the replacement
    return html.replace(
      CHARSET,
      () => `${CHARSET}\n    <script>(${String(bootGuard)})(${JSON.stringify(guard)});</script>`,
    );
  },
});

/**
 * A token's colour as `#rrggbb`, for what reads no oklch: the browser's bar (`theme-color`) and the installed app's
 * splash (the manifest's `background_color`).
 */
const hexOf = (value: string): string => {
  const colour = parseColor(value);
  if (colour === undefined) throw new Error(`the paper needs an oklch colour, not ${value}`);
  const byte = (linear: number): string =>
    Math.round(255 * (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055))
      .toString(16)
      .padStart(2, "0");
  return `#${colour.rgb.map(byte).join("")}`;
};

/** The paper of each theme (`--background`): one source for the head, the browser's bar and the manifest. */
const PAPER = { light: rolesOf(":root")("background"), dark: rolesOf(".dark")("background") };

/**
 * The page's paper from its first byte, before the style sheet and the app (C-7): the head says the colour of the
 * paper (`--background`) and of the nameless spinner `index.html` shows when the app is slow to come (`.boot-wait`,
 * `--muted-foreground`; C-10), as the tokens give them, in the light or dark the device asks for, and the browser's bar
 * is the paper too (`theme-color`). The device's setting is the only theme the app has (tokens.md), so a media query
 * says it before any script runs. Dev and build alike.
 */
const paperFirst = (): Plugin => ({
  name: "nabom-paper-first",
  transformIndexHtml: (html) => {
    const [light, dark] = [rolesOf(":root"), rolesOf(".dark")];
    const paper = (role: (name: string) => string): string =>
      `html{background:${role("background")}}.boot-wait{color:${role("muted-foreground")}}`;
    const bar = (theme: "light" | "dark"): string =>
      `<meta name="theme-color" content="${hexOf(PAPER[theme])}" media="(prefers-color-scheme: ${theme})" />`;
    if (!html.includes(CHARSET)) throw new Error(`the paper needs the page's ${CHARSET}`);
    return html.replace(
      CHARSET,
      () =>
        `${CHARSET}\n    <style>${paper(light)}@media (prefers-color-scheme: dark){${paper(dark)}}</style>\n    ${bar("light")}\n    ${bar("dark")}`,
    );
  },
});

/** The stylesheet link the build writes for the app's style sheet (`toStyleSheetLinkTag` of Vite's build-html). */
const SHEET_LINK = /<link rel="stylesheet" crossorigin href="([^"]+\.css)">/g;

/**
 * The app's style sheet does not hold the first paint (J-16 of the design review of #120): a stylesheet link holds every
 * paint until the sheet has come, and the paper and the spinner `paperFirst` puts in the head were not painted before
 * it. It is linked as a preload that becomes the stylesheet when it has come (the loadCSS way: fetched first, with the
 * page's own priority); `main.tsx` draws the app only once it is on (`appSheetOn`), so no frame of the app is unstyled,
 * and the boot guard hears a sheet that cannot be had (`guardBoot`).
 */
const sheetAfterPaper = (): Plugin => ({
  name: "nabom-sheet-after-paper",
  apply: "build",
  transformIndexHtml: (html) => {
    const links = [...html.matchAll(SHEET_LINK)];
    if (links.length !== 1)
      throw new Error(`the page should link one style sheet, not ${links.length}`);
    return html.replace(
      SHEET_LINK,
      (_, href: string) =>
        `<link rel="preload" as="style" crossorigin href="${href}" ${APP_SHEET} onload="this.onload=null;this.rel='stylesheet'">`,
    );
  },
});

/**
 * The inner packages only define things as they are read, so the bundler leaves out a module of theirs that nothing is
 * taken from. Without this, the one number the app takes from `@nabom/contract` brought every schema of the contract into
 * the first load. It is said here and not in their `package.json`, which the Worker's build reads too.
 */
const INNER_PACKAGES = /\/packages\/(contract|domain|kernel)\/src\//;

export default defineConfig({
  worker: { format: "es" },
  build: {
    rolldownOptions: {
      treeshake: { moduleSideEffects: [{ test: INNER_PACKAGES, sideEffects: false }] },
    },
  },
  // The dev scanner skips workers and lazy chunks. Resolve these before a running page needs them.
  optimizeDeps: {
    include: [
      "@uppy/core",
      "@uppy/xhr-upload",
      "exifreader/core",
      "exifreader/formats",
      "exifreader/tags/exif",
      "libheif-js/libheif-wasm/libheif.js",
    ],
  },
  define: {
    "import.meta.env.VITE_POSTHOG_KEY": JSON.stringify(posthog?.key ?? ""),
    "import.meta.env.VITE_POSTHOG_API_HOST": JSON.stringify(posthog?.proxy ?? ""),
    "import.meta.env.VITE_APP_BUILD": JSON.stringify(buildId()),
  },
  plugins: [
    // compiles `messages/` into `src/shared/i18n/paraglide` (options: project.inlang/paraglide.config.ts)
    paraglideVitePlugin({ project: "./project.inlang" }),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    mockWorker(),
    guardBoot(),
    paperFirst(),
    sheetAfterPaper(),
    thirdPartyNotices(fileURLToPath(new URL(".", import.meta.url))),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: "나봄로그",
        short_name: "나봄로그",
        lang: "ko",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: hexOf(PAPER.light),
        theme_color: "#437A37",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,wasm,css,html,woff2,webp,png,svg}"],
        // the notices are no part of an install: the server's as long as it answers (5 s), else the last ones this device was given
        runtimeCaching: [
          {
            urlPattern: `/${NOTICES_FILE}`,
            handler: "NetworkFirst",
            options: {
              cacheName: "notices",
              networkTimeoutSeconds: 5,
              plugins: [
                {
                  // an error of the server, or a page in the file's place, is no answer: it is not kept, and the kept one is given
                  // (the function is written into `sw.js` as it stands: it names nothing from outside itself)
                  fetchDidSucceed: async ({ response }) => {
                    const type = response.headers.get("Content-Type") ?? "";
                    if (response.ok && type.startsWith("application/json")) return response;
                    throw new Error("the server did not answer with the notices");
                  },
                },
              ],
            },
          },
        ],
        importScripts: ["/push-sw.js"],
        navigateFallbackDenylist: [/^\/v1\//, /^\/api\//, /^\/mcp/],
      },
    }),
  ],
  resolve: { alias: { "~": new URL("./src", import.meta.url).pathname } },
  server: {
    port: 5173,
    strictPort: true,
    proxy:
      process.env["VITE_API_PROXY"] === undefined
        ? {}
        : {
            "/v1": process.env["VITE_API_PROXY"],
            "/api": process.env["VITE_API_PROXY"],
          },
  },
});
