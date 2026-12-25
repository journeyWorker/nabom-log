import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { NOTICES_FILE, type Notice } from "~/shared/pwa/notices-file.ts";
import { thirdPartyNotices } from "../notices/plugin.ts";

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
      "main.js": `import shown from "shown"; console.log(shown);`,
      ...dependency("shown", true),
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
      ["shown", "the licence of shown"],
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

  it("stop the build for a package whose code ships and that has no notice, the worker's too", async () => {
    // a private package is one the scan leaves out without a word
    const failed = built({
      "main.js": `import hidden from "page-hidden"; console.log(hidden); ${WORKER}`,
      "worker.js": `import hidden from "worker-hidden"; postMessage(hidden);`,
      ...dependency("page-hidden", true, { private: true }),
      ...dependency("worker-hidden", true, { private: true }),
    });
    await expect(failed).rejects.toThrow(
      /page-hidden@1\.0\.0: its code ships and it has no notice/,
    );
    await expect(failed).rejects.toThrow(
      /worker-hidden@1\.0\.0: its code ships and it has no notice/,
    );
  });

  it("stop the build that finds no package in its chunks", async () => {
    await expect(built({ "main.js": "console.log(1);" })).rejects.toThrow(
      /no package was found in the chunks/,
    );
  });

  it("put a package's NOTICE after its licence", async () => {
    const notices = await built({
      "main.js": `import noted from "noted"; console.log(noted);`,
      ...dependency("noted", true),
      "node_modules/noted/NOTICE": "the notice of noted\n",
    });
    expect(notices.map(({ text }) => text)).toEqual([
      "the licence of noted\n\nthe notice of noted",
    ]);
  });

  it("give a package with no licence file the text listed for it, while it keeps that licence", async () => {
    const under = (license: string) =>
      built({
        "main.js": `import bare from "bare"; console.log(bare);`,
        ...dependency("bare", false, { license }),
        "notices/notices.json": JSON.stringify({
          installed: [],
          written: [],
          missingTexts: { bare: { license: "MIT", textFile: "licenses/bare.txt" } },
        }),
        "notices/licenses/bare.txt": "the text put by for bare\n",
      });
    expect((await under("MIT")).map(({ text }) => text)).toEqual(["the text put by for bare"]);
    await expect(under("ISC")).rejects.toThrow(
      /bare@1\.0\.0: its licence is ISC, the text listed under missingTexts is MIT/,
    );
  });

  it("say of a listed text that it is the whole source repository's, and nothing of the others", async () => {
    const notices = await built({
      "main.js": `import part from "part"; import bare from "bare"; console.log(part, bare);`,
      ...dependency("part", false),
      ...dependency("bare", false),
      "notices/notices.json": JSON.stringify({
        installed: [],
        written: [],
        missingTexts: {
          part: { license: "MIT", textFile: "licenses/all.txt", wholeRepository: true },
          bare: { license: "MIT", textFile: "licenses/bare.txt" },
        },
      }),
      "notices/licenses/all.txt": "the licences of all of the repository\n",
      "notices/licenses/bare.txt": "the text put by for bare\n",
    });
    expect(notices.map(({ name, wholeRepository }) => [name, wholeRepository])).toEqual([
      ["bare", undefined],
      ["part", true],
    ]);
  });

  it("read a written entry's version from the package that holds it, and stop when the shipped file says another", async () => {
    const holding = (inside: string) =>
      built({
        "main.js": `import holder from "holder"; console.log(holder);`,
        ...dependency("holder", true, { bundled: { codec: "2.5.0" } }),
        "node_modules/holder/codec.wasm": `codec ${inside}`,
        "notices/notices.json": JSON.stringify({
          installed: [],
          written: [
            {
              name: "codec",
              versionFrom: { package: "holder", field: "bundled.codec" },
              license: "LGPL-3.0-or-later",
              source: "https://example.com/codec/v{version}",
              textFile: "licenses/codec.txt",
              inFile: { package: "holder", path: "codec.wasm" },
            },
          ],
          missingTexts: {},
        }),
        "notices/licenses/codec.txt": "the licence of codec\n",
      });
    expect((await holding("2.5.0")).find(({ name }) => name === "codec")).toEqual({
      name: "codec",
      version: "2.5.0",
      license: "LGPL-3.0-or-later",
      source: "https://example.com/codec/v2.5.0",
      text: "the licence of codec",
    });
    await expect(holding("2.6.0")).rejects.toThrow(
      /codec: holder\/codec\.wasm does not say version 2\.5\.0/,
    );
  });
});
