import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { NOTICES_FILE, type Notice, thirdPartyNotices } from "../notices/plugin.ts";

const roots: Array<string> = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** A dependency of the fixture; `manifest` overrides its `package.json` (`undefined` drops a field). */
const dependency = (
  name: string,
  licenceFile: boolean,
  manifest: Record<string, unknown> = {},
): Record<string, string> => ({
  [`node_modules/${name}/package.json`]: JSON.stringify({
    name,
    version: "1.0.0",
    type: "module",
    license: "MIT",
    repository: `github:example/${name}`,
    ...manifest,
  }),
  [`node_modules/${name}/index.js`]: `export default ${JSON.stringify(name)};`,
  ...(licenceFile ? { [`node_modules/${name}/LICENSE`]: `the licence of ${name}\n` } : {}),
});

/** The notices a build of a page and its worker writes. */
const built = async (files: Record<string, string>): Promise<ReadonlyArray<Notice>> => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "nabom-notices-")));
  roots.push(root);
  const all = {
    "package.json": JSON.stringify({ name: "fixture", version: "0.0.0", private: true }),
    "notices/notices.json": JSON.stringify({ installed: [], written: [], missingTexts: {} }),
    ...files,
  };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  const result = await build({
    root,
    configFile: false,
    logLevel: "silent",
    worker: { format: "es" },
    build: { write: false, rollupOptions: { input: join(root, "main.js") } },
    plugins: thirdPartyNotices(root),
  });
  const file = [result]
    .flat()
    .flatMap((one) => ("output" in one ? one.output : []))
    .find((output) => output.fileName === NOTICES_FILE);
  if (file?.type !== "asset") throw new Error("the build wrote no notices");
  return JSON.parse(String(file.source)) as ReadonlyArray<Notice>;
};

const WORKER = `new Worker(new URL("./worker.js", import.meta.url), { type: "module" });`;

describe("the third-party notices of a web build", () => {
  it("name a package that only a Web Worker imports", async () => {
    const notices = await built({
      "main.js": `import page from "page-only"; console.log(page); ${WORKER}`,
      "worker.js": `import inside from "worker-only"; postMessage(inside);`,
      ...dependency("page-only", true),
      ...dependency("worker-only", true),
    });
    expect(notices.map(({ name, text }) => [name, text])).toEqual([
      ["page-only", "the licence of page-only"],
      ["worker-only", "the licence of worker-only"],
    ]);
  });

  it("stop the build for a package with no licence text, the worker's too", async () => {
    await expect(
      built({
        "main.js": WORKER,
        "worker.js": `import inside from "no-text"; postMessage(inside);`,
        ...dependency("no-text", false),
      }),
    ).rejects.toThrow(/no-text@1\.0\.0: no full licence text/);
  });

  it("name what notices.json lists and no bundle shows", async () => {
    const notices = await built({
      "main.js": "console.log(1);",
      "notices/notices.json": JSON.stringify({
        installed: [{ package: "style-only" }],
        written: [
          {
            name: "A Font",
            version: "1.00",
            license: "OFL-1.1",
            source: "https://example.com/font",
            textFile: "licenses/font.txt",
          },
        ],
        missingTexts: {},
      }),
      "notices/licenses/font.txt": "the licence of the font\n",
      ...dependency("style-only", true),
    });
    expect(notices.map(({ name, text }) => [name, text])).toEqual([
      ["A Font", "the licence of the font"],
      ["style-only", "the licence of style-only"],
    ]);
  });

  it("stop the build for a package with no licence identifier or no source", async () => {
    const failed = built({
      "main.js": `import a from "unlicensed"; import b from "unsourced"; console.log(a, b);`,
      ...dependency("unlicensed", true, { license: undefined }),
      ...dependency("unsourced", true, { repository: undefined }),
    });
    await expect(failed).rejects.toThrow(/unlicensed@1\.0\.0: no licence identifier/);
    await expect(failed).rejects.toThrow(/unsourced@1\.0\.0: no source URL/);
  });

  it("stop the build for a package whose code ships and that has no notice", async () => {
    // a private package is one the scan leaves out without a word
    await expect(
      built({
        "main.js": `import hidden from "hidden"; console.log(hidden);`,
        ...dependency("hidden", true, { private: true }),
      }),
    ).rejects.toThrow(/hidden@1\.0\.0: its code ships and it has no notice/);
  });
});
