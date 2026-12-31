/**
 * The notices of the third-party code and assets a web build ships, written to `dist/third-party-notices.json`: name,
 * version, licence identifier, source URL and the licence's full text, one entry each.
 *
 * `rollup-plugin-license` reads what the bundler put into the chunks, in the page's build and in every Web Worker's (Vite's
 * `build.license` reads the page's only). What no bundler sees (a font, the codec inside a `.wasm`, the service worker,
 * style sheets, copied or generated source) is listed in `notices.json`, with the texts in `licenses/`. A package without
 * an identifier, a source or a text stops the build. The app does not load the file as it opens: the settings' licences
 * ask for it when they are opened.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { Predicate, Schema } from "effect";
import license, { type Dependency } from "rollup-plugin-license";
import type { PluginOption } from "vite-plus";
import { NOTICES_FILE, type Notice } from "../src/shared/pwa/notices-file.ts";

/** A file of an installed package. */
const PackageFile = Schema.Struct({ package: Schema.String, path: Schema.String });

/** `notices.json`. A `textFile` is relative to it. */
const Listed = Schema.Struct({
  /** Installed packages the bundle does not show; `from` is the package that depends on one the app does not. */
  installed: Schema.Array(
    Schema.Struct({ package: Schema.String, from: Schema.optionalKey(Schema.String) }),
  ),
  /** What is no installed package. `{version}` in `source` is filled in. */
  written: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      version: Schema.optionalKey(Schema.String),
      /** The version a field of an installed package's `package.json` gives (`version` unless said). */
      versionFrom: Schema.optionalKey(
        Schema.Struct({ package: Schema.String, field: Schema.optionalKey(Schema.String) }),
      ),
      license: Schema.String,
      source: Schema.String,
      textFile: Schema.String,
      /** A shipped file that must say the version, so that an upgrade cannot leave the entry behind. */
      inFile: Schema.optionalKey(PackageFile),
    }),
  ),
  /** Texts of packages published without a licence file, for as long as they declare this licence. */
  missingTexts: Schema.Record(
    Schema.String,
    Schema.Struct({
      license: Schema.String,
      textFile: Schema.String,
      /** The text is the file of the package's whole source repository, where other licences than its own stand too. */
      wholeRepository: Schema.optionalKey(Schema.Literal(true)),
    }),
  ),
});
const decodeListed = Schema.decodeUnknownSync(Schema.fromJsonString(Listed));

/** A `package.json`: what the notices read by name, and every other field for `versionFrom`. */
const Manifest = Schema.StructWithRest(
  Schema.Struct({
    name: Schema.optionalKey(Schema.String),
    version: Schema.optionalKey(Schema.String),
    license: Schema.optionalKey(Schema.Unknown),
    repository: Schema.optionalKey(Schema.Unknown),
    homepage: Schema.optionalKey(Schema.Unknown),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
const decodeManifest = Schema.decodeUnknownSync(Schema.fromJsonString(Manifest));

/** What is known of a package before it is checked. */
interface Found {
  readonly name: string;
  readonly version: string;
  readonly license: unknown;
  readonly repository: unknown;
  readonly homepage: unknown;
  readonly licenseText: string | null;
  readonly noticeText: string | null;
}

/** Where a package is installed, looked up as Node does (its `exports` may hide its `package.json`). */
const packageDir = (name: string, from: string): string => {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (dir === dirname(dir)) throw new Error(`third-party notices: ${name} is not installed`);
  }
};

const manifestOf = (dir: string): typeof Manifest.Type =>
  decodeManifest(readFileSync(join(dir, "package.json"), "utf8"));

const fileText = (dir: string, pattern: RegExp): string | null => {
  const file = readdirSync(dir)
    .sort()
    .find((name) => pattern.test(name));
  return file === undefined ? null : readFileSync(join(dir, file), "utf8");
};

const installed = (name: string, from: string): Found => {
  const dir = packageDir(name, from);
  const manifest = manifestOf(dir);
  return {
    name: manifest.name ?? "",
    version: manifest.version ?? "",
    license: manifest.license,
    repository: manifest.repository,
    homepage: manifest.homepage,
    licenseText: fileText(dir, /^(licen[cs]e|copying)/i),
    noticeText: fileText(dir, /^notice/i),
  };
};

/** The page of a package's source, from the forms `package.json` allows for `repository`. */
const sourceUrl = (repository: unknown, homepage: unknown): string | undefined => {
  const given =
    typeof repository === "string"
      ? repository
      : Predicate.hasProperty(repository, "url") && typeof repository.url === "string"
        ? repository.url
        : undefined;
  const url = given
    ?.replace(/^git\+/, "")
    .replace(/^(git|ssh):\/\/(git@)?/, "https://")
    .replace(/^(github:)?(?=[\w.-]+\/[\w.-]+$)/, "https://github.com/")
    .replace(/\.git$/, "");
  return [url, homepage].find(
    (candidate): candidate is string =>
      typeof candidate === "string" && /^https?:\/\//.test(candidate),
  );
};

/** The folder of the installed package a module belongs to. */
const PACKAGE_DIR = /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//;

/** Every entry of the file, and what is wrong with the ones that cannot be written. */
const gather = (
  appRoot: string,
  bundled: Iterable<Dependency>,
  shipped: Iterable<string>,
): { readonly notices: ReadonlyArray<Notice>; readonly problems: ReadonlyArray<string> } => {
  const listDir = join(appRoot, "notices");
  const listed = decodeListed(readFileSync(join(listDir, "notices.json"), "utf8"));
  const textOf = (file: string): string => readFileSync(join(listDir, file), "utf8");
  const notices = new Map<string, Notice>();
  const seen = new Set<string>();
  const problems: Array<string> = [];

  const add = (entry: {
    readonly name: string;
    readonly version: string | undefined;
    readonly license: unknown;
    readonly source: string | undefined;
    readonly text: string | null | undefined;
    readonly wholeRepository?: true | undefined;
  }): void => {
    const { name, version, source, text, wholeRepository } = entry;
    const key = version === undefined ? name : `${name}@${version}`;
    seen.add(key);
    const identifier =
      typeof entry.license === "string" && !/^(UNLICENSED$|SEE |$)/.test(entry.license)
        ? entry.license
        : undefined;
    if (identifier === undefined)
      problems.push(`${key}: no licence identifier in its package.json`);
    if (source === undefined) problems.push(`${key}: no source URL in its package.json`);
    if (!text?.trim())
      problems.push(
        `${key}: no full licence text (no licence file in the package; put upstream's in notices/licenses and name it under missingTexts)`,
      );
    else if (identifier !== undefined && source !== undefined)
      notices.set(key, {
        name,
        ...(version === undefined ? {} : { version }),
        license: identifier,
        source,
        text: text.trimEnd(),
        ...(wholeRepository === undefined ? {} : { wholeRepository }),
      });
  };

  const addPackage = (found: Found): void => {
    const listedText = listed.missingTexts[found.name];
    let text = found.licenseText;
    let wholeRepository: true | undefined;
    if (!text?.trim() && listedText !== undefined) {
      if (listedText.license !== found.license)
        problems.push(
          `${found.name}@${found.version}: its licence is ${String(found.license)}, the text listed under missingTexts is ${listedText.license}`,
        );
      else {
        text = textOf(listedText.textFile);
        wholeRepository = listedText.wholeRepository;
      }
    }
    add({
      name: found.name,
      version: found.version,
      license: found.license,
      source: sourceUrl(found.repository, found.homepage),
      // Apache-2.0 §4(d): a NOTICE goes where its licence goes
      text: text && found.noticeText ? `${text.trimEnd()}\n\n${found.noticeText}` : text,
      wholeRepository,
    });
  };

  for (const dependency of bundled)
    addPackage({
      name: dependency.name ?? "",
      version: dependency.version ?? "",
      license: dependency.license,
      repository: dependency.repository,
      homepage: dependency.homepage,
      licenseText: dependency.licenseText,
      noticeText: dependency.noticeText,
    });

  for (const entry of listed.installed)
    addPackage(
      installed(
        entry.package,
        entry.from === undefined ? appRoot : packageDir(entry.from, appRoot),
      ),
    );

  for (const entry of listed.written) {
    let version = entry.version;
    if (entry.versionFrom !== undefined) {
      const { package: name, field = "version" } = entry.versionFrom;
      let value: unknown = manifestOf(packageDir(name, appRoot));
      for (const step of field.split("."))
        value = Predicate.hasProperty(value, step) ? value[step] : undefined;
      if (typeof value !== "string") {
        problems.push(`${entry.name}: ${name}'s package.json has no ${field}`);
        continue;
      }
      version = value;
    }
    if (entry.inFile !== undefined) {
      const { package: name, path } = entry.inFile;
      const shipped = readFileSync(join(packageDir(name, appRoot), path));
      if (version === undefined || !shipped.includes(version))
        problems.push(
          `${entry.name}: ${name}/${path} does not say version ${String(version)}; read what it holds now and correct notices.json`,
        );
    }
    add({
      name: entry.name,
      version,
      license: entry.license,
      source: entry.source.replace("{version}", version ?? ""),
      text: textOf(entry.textFile),
    });
  }

  // rollup-plugin-license skips a private or a nameless package without a word: every package whose code is in a chunk
  // must have been met above (the workspace's own `@nabom/*` are ours)
  const packages = [...shipped];
  if (packages.length === 0)
    problems.push(
      "no package was found in the chunks: their modules are not under node_modules as the notices look for them",
    );
  for (const dir of packages) {
    const { name, version } = manifestOf(dir);
    if (!name || !version)
      problems.push(`${dir}: its code ships and its package.json has no name and version`);
    else if (!name.startsWith("@nabom/") && !seen.has(`${name}@${version}`))
      problems.push(
        `${name}@${version}: its code ships and it has no notice (private: true?); list it under written in notices.json`,
      );
  }

  return {
    notices: [...notices.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, notice]) => notice),
    problems,
  };
};

/** The notices of the app at `appRoot`, which holds `notices/notices.json` and `package.json`. */
export const thirdPartyNotices = (appRoot: string): Array<PluginOption> => {
  const bundled = new Map<string, Dependency>();
  const shipped = new Set<string>();
  const scan = (): Array<PluginOption> => [
    // written against Rollup's types; Rolldown runs the same hooks
    {
      ...license({
        cwd: appRoot,
        sourcemap: false,
        thirdParty: {
          multipleVersions: true,
          output: (dependencies) => {
            for (const dependency of dependencies)
              bundled.set(`${dependency.name}@${dependency.version}`, dependency);
          },
        },
      }),
      apply: "build",
    },
    {
      name: "nabom-notices-shipped",
      apply: "build",
      renderChunk(_code, chunk) {
        for (const [id, module] of Object.entries(chunk.modules)) {
          const dir = PACKAGE_DIR.exec(id)?.[1];
          if (dir !== undefined && module.renderedLength > 0) shipped.add(dir);
        }
        return null;
      },
    },
  ];

  return [
    ...scan(),
    {
      name: "nabom-third-party-notices",
      apply: "build",
      // a worker is a build of its own, with plugins of its own; it is done before the page's bundle is written
      config: () => ({ worker: { plugins: scan } }),
      generateBundle: {
        order: "post",
        handler() {
          const { notices, problems } = gather(appRoot, bundled.values(), shipped);
          if (problems.length > 0)
            this.error(`the third-party notices are incomplete:\n${problems.join("\n")}`);
          this.emitFile({
            type: "asset",
            fileName: NOTICES_FILE,
            source: `${JSON.stringify(notices, null, 1)}\n`,
          });
        },
      },
    },
  ];
};
