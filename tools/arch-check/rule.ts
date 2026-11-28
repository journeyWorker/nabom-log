/** What a rule is, and the one place that decides which file a rule reads. */
import { lineOf, type AstNode, type SourceFile } from "./source.ts";

export interface Violation {
  readonly rule: string;
  readonly path: string;
  /** 0 when the finding belongs to the whole file. */
  readonly line: number;
  readonly message: string;
}

/** What a rule may know besides the sources: the root of the checked tree (where generated documents live). */
export interface CheckContext {
  readonly root: string;
}

export interface ArchRule {
  readonly id: string;
  readonly run: (
    sources: ReadonlyArray<SourceFile>,
    context: CheckContext,
  ) => ReadonlyArray<Violation>;
}

export const violationAt = (
  rule: string,
  file: SourceFile,
  node: AstNode,
  message: string,
): Violation => ({ rule, path: file.path, line: lineOf(file.text, node.start), message });

/** A comment carrying `marker` on the node's line or the three lines above it states why the exception is there. */
export const marked = (file: SourceFile, node: AstNode, marker: string): boolean => {
  const line = lineOf(file.text, node.start);
  return file.text
    .split("\n")
    .slice(Math.max(0, line - 4), line)
    .some((text) => text.includes(marker));
};

// Scopes. A path is relative to the checked root, with `/` separators.
const TEST = /(^|\/)(test|e2e)\/|\.(test|spec)\.tsx?$/;

export const isTest = (path: string): boolean => TEST.test(path);

/** What ships: `src/` of a package or an app. */
export const isShipped = (path: string): boolean =>
  /^(packages|apps)\/[^/]+\/src\//.test(path) && !isTest(path);

/** Server-side code: every package's src and apps/api/src. */
export const isBackend = (path: string): boolean =>
  /^(packages\/[^/]+|apps\/api)\/src\//.test(path) && !isTest(path);

/** The Worker entry and the composition roots: the only files that run Effects, read the environment, tell time. */
export const isEntry = (path: string): boolean =>
  /^apps\/[^/]+\/src\/(main|app-layer|app-layer-[^/]+)\.ts$/.test(path);

export const isBrowser = (path: string): boolean => path.startsWith("apps/web/");

/** Where a port's implementation lives. */
export const isPortImplementation = (path: string): boolean =>
  /^(packages\/adapters|apps\/api)\/src\//.test(path) && !isTest(path);

/** Backend code that is neither an entry nor the browser: where the entry-only rules apply. */
export const isProgramBody = (path: string): boolean =>
  isBackend(path) && !isEntry(path) && !isBrowser(path);

/** Hand-written source a tool of this repo is held to as well. */
export const isToolSource = (path: string): boolean => path.startsWith("tools/") && !isTest(path);
