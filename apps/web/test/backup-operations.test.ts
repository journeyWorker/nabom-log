import { contractOperations, DataSpec } from "@nabom/contract";
import { Result, Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";
import {
  DATA_WRITES,
  exportFilePath,
  exportsGet,
  importsGet,
  importUploadPath,
} from "~/shared/api/operations-data.ts";

/** The web's calls of the `data` plugin are held to the contract's own routes and input Schemas. */
const operations = contractOperations([DataSpec]);
const routeOf = (name: string) => operations.find((operation) => operation.name === name);

const EXPORT = "exp_01930000-0000-7000-8000-000000000001";
const IMPORT = "imp_01930000-0000-7000-8000-000000000002";

describe("the data operations of the web are the contract's", () => {
  test("each read is a route of the contract", () => {
    expect(routeOf("exports.get")?.routes[0]?.path).toBe("/v1/exports/{id}");
    expect(exportsGet.path({ id: EXPORT })).toBe(`/v1/exports/${EXPORT}`);
    expect(importsGet.path({ id: IMPORT })).toBe(`/v1/imports/${IMPORT}`);
  });

  const inputs = {
    "exports.create": { id: EXPORT },
    "imports.apply": {
      id: IMPORT,
      planDigest: "ab".repeat(32),
      confirmOtherAccount: true,
      today: "2026-11-26",
    },
    "imports.delete": { id: IMPORT },
  } as const;

  for (const [name, input] of Object.entries(inputs)) {
    test(`${name}: the method, the path and the body`, () => {
      const write = DATA_WRITES[name as keyof typeof DATA_WRITES];
      const spec = routeOf(name);
      const route = spec?.routes[0];
      expect(route?.method).toBe(write.method);
      const path = (route?.path ?? "").replaceAll(/\{(\w+)\}/g, (_, key: string) =>
        String(input[key as "id"]),
      );
      expect(write.path(input as never)).toBe(path);
      const wire: object = JSON.parse(JSON.stringify(write.body?.(input as never) ?? {}));
      const sent = { ...wire, id: input.id };
      const decoded = Schema.decodeUnknownResult(spec?.spec.input ?? Schema.Never)(sent, {
        onExcessProperty: "error",
      });
      expect(Result.isSuccess(decoded)).toBe(true);
    });
  }

  test("the routes that carry a file", () => {
    expect(exportFilePath(EXPORT, "bundle")).toBe(`/v1/exports/${EXPORT}/bundle`);
    expect(exportFilePath(EXPORT, "someday")).toBe(`/v1/exports/${EXPORT}/someday`);
    expect(importUploadPath(IMPORT)).toBe(`/v1/imports?id=${IMPORT}`);
  });
});
