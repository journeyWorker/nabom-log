/**
 * `bun run gen` writes every generated file; `bun run gen:check` writes nothing and fails when a file on disk is not the
 * generator's output, byte for byte. A generated file is never edited by hand.
 *
 * Generated: `docs/api/operations.json` (every operation, its routes and its command words: what the structure checks
 * read), `docs/api/openapi.json` (OpenAPI 3.1; QUERY is under `x-oai-additionalOperations`), `docs/cli/nabom.cli.json`
 * (the `schema` documents of the CLI).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildTool } from "../apps/cli/src/tool.ts";
import { cliDocuments } from "../apps/cli/src/spec-document.ts";
import {
  API_SCHEMA_VERSION,
  type ContractOperation,
  FAILURE_CODES,
  FailureEnvelope,
  SuccessEnvelope,
  contractOperations,
  setup,
  specsOf,
} from "@nabom/contract";
import { Schema } from "effect";

const ROOT = resolve(import.meta.dirname, "..");

const codeOf = (error: unknown): string =>
  FAILURE_CODES.find((defined) => defined.carriers.some((carrier) => carrier === error))?.code ??
  "INTERNAL";

const operationRecords = (operation: ContractOperation) =>
  operation.routes.map((route) => ({
    name: operation.name,
    method: route.method,
    path: route.path,
    plugin: operation.plugin,
    port: operation.port.name,
    effect: operation.spec.effect,
    summary: operation.spec.summary,
    audience: operation.spec.audience,
    surfaces: operation.spec.surfaces,
    schemaVersion: operation.spec.schemaVersion,
    errors: operation.spec.errors.map(codeOf),
    cli: operation.cli,
  }));

const document = (schema: Schema.Top) => Schema.toJsonSchemaDocument(schema).schema;

const openApiOperation = (operation: ContractOperation, method: string) => ({
  operationId: `${operation.name}.${method.toLowerCase()}`,
  summary: operation.spec.summary,
  ...(method === "QUERY" || method === "POST" || method === "PATCH"
    ? {
        requestBody: {
          content: { "application/json": { schema: document(operation.spec.input) } },
        },
      }
    : {}),
  responses: {
    "200": {
      description: "ok",
      content: { "application/json": { schema: document(SuccessEnvelope(operation.spec.output)) } },
    },
    default: {
      description: "failure",
      content: { "application/json": { schema: document(FailureEnvelope) } },
    },
  },
});

const openApi = (operations: ReadonlyArray<ContractOperation>) => {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const operation of operations)
    for (const route of operation.routes) {
      const entry = (paths[route.path] ??= {});
      if (route.method === "QUERY") {
        const extra = (entry["x-oai-additionalOperations"] ??= {});
        if (typeof extra === "object" && extra !== null)
          Object.assign(extra, { QUERY: openApiOperation(operation, "QUERY") });
      } else entry[route.method.toLowerCase()] = openApiOperation(operation, route.method);
    }
  return { openapi: "3.1.0", info: { title: "nabom-log", version: API_SCHEMA_VERSION }, paths };
};

const text = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** Every generated file: its path from the repo root and what it must hold. */
export const generated = (): ReadonlyMap<string, string> => {
  const operations = contractOperations(specsOf(setup));
  return new Map([
    ["docs/api/operations.json", text(operations.flatMap(operationRecords))],
    ["docs/api/openapi.json", text(openApi(operations))],
    ["docs/cli/nabom.cli.json", text(cliDocuments(buildTool(setup)))],
  ]);
};

if (import.meta.main) {
  const check = process.argv.includes("--check");
  const rootAt = process.argv.indexOf("--root");
  const root = rootAt === -1 ? ROOT : resolve(process.argv[rootAt + 1] ?? ROOT);
  const drifted: Array<string> = [];
  for (const [path, content] of generated()) {
    const full = join(root, path);
    const current = existsSync(full) ? readFileSync(full, "utf8") : undefined;
    if (current === content) continue;
    if (check) drifted.push(path);
    else {
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
      console.error(`wrote ${path}`);
    }
  }
  if (drifted.length > 0) {
    console.error(`gen:check: not the generator's output: ${drifted.join(", ")} (run bun run gen)`);
    process.exit(1);
  }
}
