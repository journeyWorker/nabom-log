import { defineConfig } from "@inlang/paraglide-js";

/**
 * The Paraglide compiler's options, read by the Vite plugin (`vite.config.ts`) and by `bun run i18n:compile`.
 * The locales and the message files are in `settings.json`. Nabom has one language, so the locale is always `ko`.
 * The output is generated, never committed (`.gitignore`), and never linted or formatted.
 *
 * `isServer` and `isDevelopment` are written out here, because the Vite plugin and the CLI would each write their own
 * (`import.meta.env?.SSR`, the mode of the build) into the same folder: the plugin's runtime has an `import.meta` that
 * `bun build` (the real-Chrome tests build the app's modules with it, as a classic script) cannot take, and a test that
 * builds the app with `vp build` rewrote the file under the others. With both written here, every compile of the folder
 * is the same bytes.
 */
export default defineConfig({
  outdir: "./src/shared/i18n/paraglide",
  strategy: ["baseLocale"],
  outputStructure: "locale-modules",
  isServer: "typeof window === 'undefined'",
  isDevelopment: "false",
  emitTsDeclarations: true,
  emitReadme: false,
  emitPrettierIgnore: false,
  includeEslintDisableComment: false,
});
