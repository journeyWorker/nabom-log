/**
 * The TypeScript the structure rules read: every hand-written `.ts`/`.tsx` below `packages/`, `apps/` and `tools/` of
 * the checked root (generated `*.gen.ts`, declaration files, build output, fixtures and node_modules left out),
 * parsed with oxc (`vite/rolldown/parseAst`), because TypeScript 7 has no JS compiler API. Which rule reads which
 * file is decided by `scope.ts`, not here.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { Schema } from "effect";
import { parseAst } from "vite/rolldown/parseAst";

export interface AstNode {
  readonly type: string;
  readonly start: number;
  readonly end: number;
}

export interface SourceFile {
  /** Path relative to the checked root, with `/` separators. */
  readonly path: string;
  readonly text: string;
  readonly program: AstNode;
}

/** A source file that cannot be read as TypeScript: the check cannot say anything about the tree. */
export class SourceUnreadable extends Schema.TaggedError<SourceUnreadable>()("SourceUnreadable", {
  message: Schema.String,
}) {}

const ROOTS = ["packages", "apps", "tools"];

const SKIP_DIRS: Readonly<Record<string, true>> = {
  node_modules: true,
  dist: true,
  "dist-qa": true,
  fixtures: true,
  ".cloudflare": true,
  ".vite": true,
  ".vite-plus": true,
  ".output": true,
  ".tanstack": true,
  coverage: true,
};

export const isNode = (value: unknown): value is AstNode =>
  typeof value === "object" &&
  value !== null &&
  "type" in value &&
  typeof value.type === "string" &&
  "start" in value &&
  typeof value.start === "number";

/** Every node below `root` (depth first), including `root`. */
export function* walk(root: AstNode): Generator<AstNode> {
  yield root;
  for (const value of Object.values(root)) {
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) yield* walk(item);
    } else if (isNode(value)) yield* walk(value);
  }
}

/** Every node below `root` (depth first) with its ancestors, outermost first. */
export function* walkWithAncestors(
  root: AstNode,
  ancestors: ReadonlyArray<AstNode> = [],
): Generator<{ readonly node: AstNode; readonly ancestors: ReadonlyArray<AstNode> }> {
  yield { node: root, ancestors };
  const below = [...ancestors, root];
  for (const value of Object.values(root)) {
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) yield* walkWithAncestors(item, below);
    } else if (isNode(value)) yield* walkWithAncestors(value, below);
  }
}

export const child = (node: AstNode, key: string): AstNode | undefined => {
  const value: unknown = Reflect.get(node, key);
  return isNode(value) ? value : undefined;
};

export const children = (node: AstNode, key: string): ReadonlyArray<AstNode> => {
  const value: unknown = Reflect.get(node, key);
  return Array.isArray(value) ? value.filter(isNode) : [];
};

/** The `name` of an Identifier. */
export const name = (node: AstNode | undefined): string | undefined => {
  if (node === undefined) return undefined;
  const value: unknown = Reflect.get(node, "name");
  return typeof value === "string" ? value : undefined;
};

/** The value of a string literal, or of a property key written as a name or a string. */
export const stringValue = (node: AstNode | undefined): string | undefined => {
  if (node === undefined) return undefined;
  if (node.type === "Identifier") return name(node);
  if (node.type !== "Literal") return undefined;
  const value: unknown = Reflect.get(node, "value");
  return typeof value === "string" ? value : undefined;
};

/** `Object.method` for a call written as `Object.method(...)`. */
export const calleeName = (node: AstNode | undefined): string | undefined => {
  if (node?.type !== "CallExpression") return undefined;
  const callee = child(node, "callee");
  if (callee?.type !== "MemberExpression") return undefined;
  const object = name(child(callee, "object"));
  const property = name(child(callee, "property"));
  return object === undefined || property === undefined ? undefined : `${object}.${property}`;
};

export const lineOf = (text: string, offset: number): number => {
  let line = 1;
  for (
    let index = text.indexOf("\n");
    index !== -1 && index < offset;
    index = text.indexOf("\n", index + 1)
  )
    line++;
  return line;
};

/** The number of lines of a text: a final newline ends the last line, it does not start another. */
export const lineCount = (text: string): number => {
  if (text.length === 0) return 0;
  let count = 1;
  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) count++;
  return text.endsWith("\n") ? count - 1 : count;
};

/** Every file below `dir` that `keep` accepts, as paths relative to `root` with `/` separators. */
export function listFiles(
  root: string,
  dir: string,
  keep: (path: string) => boolean,
  skip: Readonly<Record<string, true>> = SKIP_DIRS,
): ReadonlyArray<string> {
  const found: Array<string> = [];
  const visit = (current: string): void => {
    if (!existsSync(current)) return;
    for (const entry of readdirSync(current).sort()) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) {
        if (!Object.hasOwn(skip, entry)) visit(full);
        continue;
      }
      const path = relative(root, full).split(sep).join("/");
      if (keep(path)) found.push(path);
    }
  };
  visit(join(root, dir));
  return found;
}

const isHandWritten = (path: string): boolean =>
  /\.tsx?$/.test(path) &&
  !path.endsWith(".d.ts") &&
  // a tool's output (TanStack Router's route tree, a generated document), not code we write
  !/\.gen\.tsx?$/.test(path);

/** Parses every hand-written TypeScript file below `<root>/packages`, `<root>/apps` and `<root>/tools`. */
export function loadSources(root: string): ReadonlyArray<SourceFile> {
  const paths = ROOTS.flatMap((dir) => listFiles(root, dir, isHandWritten));
  return paths.map((path) => {
    const text = readFileSync(join(root, path), "utf8");
    try {
      const program: unknown = parseAst(text, { lang: path.endsWith("x") ? "tsx" : "ts" }, path);
      if (!isNode(program))
        throw new SourceUnreadable({ message: `${path}: the parser returned no program` });
      return { path, text, program };
    } catch (error) {
      if (error instanceof SourceUnreadable) throw error;
      throw new SourceUnreadable({
        message: `${path} does not parse: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  });
}
