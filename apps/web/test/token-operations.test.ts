import { AccountSpec, contractOperations } from "@nabom/contract";
import { Result, Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { WRITE_OPERATIONS } from "~/shared/api/operations.ts";
import { tokensCreate, tokensDelete, tokensList } from "~/shared/api/operations-account.ts";

/** The web's calls of the access tokens are held to the contract's own routes and input Schemas. */
const operations = contractOperations([AccountSpec]);
const specOf = (name: string) => operations.find((operation) => operation.name === name);

const TOKEN = "tok_01930000-0000-7000-8000-000000000001";

describe("the token operations of the web are the contract's", () => {
  test("the list is a route of the contract", () => {
    const route = specOf(tokensList.name)?.routes.find((each) => each.method === tokensList.method);
    expect(route?.path).toBe(tokensList.path({}));
  });

  const inputs = {
    "tokens.create": { id: TOKEN, name: "노트북", mode: "write" },
    "tokens.delete": { id: TOKEN },
  } as const;
  const writes = { "tokens.create": tokensCreate, "tokens.delete": tokensDelete } as const;

  for (const [name, input] of Object.entries(inputs)) {
    test(`${name}: the method, the path and the body`, () => {
      const write = writes[name as keyof typeof writes];
      const spec = specOf(name);
      const route = spec?.routes[0];
      expect(route?.method).toBe(write.method);
      expect(write.path(input as never)).toBe((route?.path ?? "").replace("{id}", TOKEN));
      const wire: object = JSON.parse(JSON.stringify(write.body?.(input as never) ?? {}));
      const decoded = Schema.decodeUnknownResult(spec?.spec.input ?? Schema.Never)(
        { ...wire, id: TOKEN },
        { onExcessProperty: "error" },
      );
      expect(Result.isSuccess(decoded)).toBe(true);
    });
  }

  test("neither is a write of the outbox: a value shown once is not kept to be sent later", () => {
    expect(Object.keys(WRITE_OPERATIONS).filter((name) => name.startsWith("tokens."))).toEqual([]);
  });
});
