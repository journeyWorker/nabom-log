/**
 * `routes-follow-url-rules`: the HTTP routes are a fold of the ports' specs, written by `bun run gen` to
 * `docs/api/operations.json` (an array of `{ name, method, path, ... }`). This reads that document, so it checks what
 * the server will serve, not what a source file says.
 *
 *  - a read is `GET` or `QUERY`, a write is `POST`, `PATCH` or `DELETE`; nothing else
 *  - the path is `/v1/...`, has no colon, and every fixed segment is kebab-case (a parameter is `{id}`)
 *  - an operation of a collection (`<collection>.<verb>`) lives under `/v1/<collection in kebab-case>`, and the
 *    collection is plural; a root operation (`<name>`) is `/v1/<name in kebab-case>`
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { field, parseJsonc } from "../lib/jsonc.ts";
import type { ArchRule, Violation } from "./rule.ts";
import { lineOf } from "./source.ts";

export const OPERATIONS = "docs/api/operations.json";

const READS = ["GET", "QUERY"];
const WRITES = ["POST", "PATCH", "DELETE"];
const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
// A plural ends in `s`; the singular nouns that end in `s` are the exceptions this rejects.
const PLURAL = /s$/;
const SINGULAR_S = /(ss|us|is)$/;

const kebab = (camel: string): string => camel.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

const problemsOf = (operation: unknown): ReadonlyArray<string> => {
  const name = field(operation, "name");
  const method = field(operation, "method");
  const path = field(operation, "path");
  if (typeof name !== "string" || typeof method !== "string" || typeof path !== "string")
    return ["an operation is not { name, method, path } of strings"];
  const problems: Array<string> = [];
  if (!READS.includes(method) && !WRITES.includes(method))
    problems.push(`${method} is neither a read (GET, QUERY) nor a write (POST, PATCH, DELETE)`);
  const effect = field(operation, "effect");
  if (typeof effect === "string") {
    if (effect === "read" && !READS.includes(method))
      problems.push(`a read is GET or QUERY, not ${method}`);
    if (effect !== "read" && !WRITES.includes(method))
      problems.push(`a ${effect} is POST, PATCH or DELETE, not ${method}`);
  }
  if (path.includes(":"))
    problems.push(`the path ${path} has a colon: use /{collection}/{id}/{verb}`);
  const segments = path.split("/").slice(1);
  if (segments[0] !== "v1") problems.push(`the path ${path} does not start with /v1/`);
  const fixed = segments.slice(1).filter((segment) => !/^\{[A-Za-z][A-Za-z0-9]*\}$/.test(segment));
  for (const segment of fixed)
    if (!KEBAB.test(segment))
      problems.push(`the segment "${segment}" of ${path} is not lower-case kebab-case`);
  const [collection] = name.split(".");
  if (name.includes(".")) {
    const expected = kebab(collection ?? "");
    // a collection is served at /v1/{collection}, or under a parent's item (/v1/plan-series/{id}/occurrences/{date})
    const at = segments.indexOf(expected);
    if (at !== 1 && !(at > 2 && /^\{[A-Za-z][A-Za-z0-9]*\}$/.test(segments[at - 1] ?? "")))
      problems.push(`${name} is served under /v1/${expected}, not ${path}`);
    if (!PLURAL.test(expected) || SINGULAR_S.test(expected))
      problems.push(`the collection ${expected} is not plural`);
  } else if (path !== `/v1/${kebab(name)}`) {
    problems.push(`the root operation ${name} is served at /v1/${kebab(name)}, not ${path}`);
  }
  return problems;
};

export const routesFollowUrlRules: ArchRule = {
  id: "routes-follow-url-rules",
  run: (_sources, { root }) => {
    const violation = (line: number, message: string): Violation => ({
      rule: "routes-follow-url-rules",
      path: OPERATIONS,
      line,
      message,
    });
    const full = join(root, OPERATIONS);
    if (!existsSync(full))
      return [violation(0, "the generated operation list is missing: run `bun run gen`")];
    const text = readFileSync(full, "utf8");
    let parsed: unknown;
    try {
      parsed = parseJsonc(text);
    } catch (error) {
      return [violation(0, `not readable as JSON: ${String(error)}`)];
    }
    if (!Array.isArray(parsed) || parsed.length === 0)
      return [
        violation(0, "the operation list is not a non-empty array of { name, method, path }"),
      ];
    return parsed.flatMap((operation: unknown) => {
      const name = field(operation, "name");
      const offset = typeof name === "string" ? text.indexOf(JSON.stringify(name)) : -1;
      return problemsOf(operation).map((message) =>
        violation(
          offset < 0 ? 0 : lineOf(text, offset),
          `${typeof name === "string" ? name : "(operation)"}: ${message}`,
        ),
      );
    });
  },
};
