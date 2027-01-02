import { AccountSpec, contractOperations } from "@nabom/contract";
import { Result, Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { WRITE_OPERATIONS } from "~/shared/api/operations.ts";
import {
  loginsDelete,
  loginsList,
  tokensCreate,
  tokensDelete,
  tokensList,
} from "~/shared/api/operations-account.ts";

/** The web's calls of the access tokens and the logins are held to the contract's own routes and input Schemas. */
const operations = contractOperations([AccountSpec]);
const specOf = (name: string) => operations.find((operation) => operation.name === name);

const TOKEN = "tok_01930000-0000-7000-8000-000000000001";

describe("the token and login operations of the web are the contract's", () => {
  test.each([tokensList, loginsList])("$name is a route of the contract", (list) => {
    const route = specOf(list.name)?.routes.find((each) => each.method === list.method);
    expect(route?.path).toBe(list.path({}));
  });

  const inputs = {
    "tokens.create": { id: TOKEN, name: "노트북", mode: "write" },
    "tokens.delete": { id: TOKEN },
    "logins.delete": { id: "aLogin01" },
  } as const;
  const writes = {
    "tokens.create": tokensCreate,
    "tokens.delete": tokensDelete,
    "logins.delete": loginsDelete,
  } as const;

  for (const [name, input] of Object.entries(inputs)) {
    test(`${name}: the method, the path and the body`, () => {
      const write = writes[name as keyof typeof writes];
      const spec = specOf(name);
      const route = spec?.routes[0];
      expect(route?.method).toBe(write.method);
      expect(write.path(input as never)).toBe((route?.path ?? "").replace("{id}", input.id));
      const wire: object = JSON.parse(JSON.stringify(write.body?.(input as never) ?? {}));
      const decoded = Schema.decodeResult(spec?.spec.input ?? Schema.Never)(
        { ...wire, id: input.id },
        { onExcessProperty: "error" },
      );
      expect(Result.isSuccess(decoded)).toBe(true);
    });
  }

  test("none is a write of the outbox: a value shown once, and the end of a login, are not kept to be sent later", () => {
    expect(Object.keys(WRITE_OPERATIONS).filter((name) => /^(tokens|logins)\./.test(name))).toEqual(
      [],
    );
  });
});
