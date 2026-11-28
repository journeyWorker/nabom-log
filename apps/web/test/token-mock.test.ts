import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { handlers } from "../mocks/handlers.ts";
import { getState, resetState } from "../mocks/store.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/** The tokens on the mock server do what the server does: each test is something a person would notice. */
const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterAll(() => server.close());

const today = todayOf();
const base = "http://localhost";

interface Token {
  readonly id: string;
  readonly prefix: string;
  readonly state: string;
  readonly secret?: string;
}
interface Answer {
  readonly status: number;
  readonly body: {
    readonly data: { readonly items: ReadonlyArray<Token> } & Token;
    readonly error: { readonly code: string };
  };
}

const send = async (method: string, path: string, body?: object): Promise<Answer> => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(method === "GET" ? {} : { "Idempotency-Key": uuidv7() }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as Answer["body"] };
};

const make = (name = "노트북", mode = "read") =>
  send("POST", "/v1/tokens", { id: newId("tok"), name, mode });

beforeEach(() => {
  resetState(today, true);
});

describe("access tokens", () => {
  test("a made token shows its value once, and the list never does", async () => {
    const made = await make();
    expect(made.status).toBe(200);
    const secret = made.body.data.secret ?? "";
    expect(secret).toMatch(/^nbm_[\w-]{43}$/);
    expect(made.body.data.prefix).toBe(secret.slice(0, 12));
    const listed = await send("GET", "/v1/tokens");
    expect(listed.body.data.items).toHaveLength(1);
    expect(JSON.stringify(listed.body)).not.toContain(secret);
    expect(JSON.stringify(getState(today))).not.toContain(secret);
  });

  test("a sixth token is refused with the conflict, and a revoke makes room", async () => {
    for (let count = 0; count < 5; count += 1) expect((await make()).status).toBe(200);
    const sixth = await make();
    expect(sixth.status).toBe(409);
    expect(sixth.body.error.code).toBe("TOKEN_CONFLICT");
    const first = (await send("GET", "/v1/tokens")).body.data.items[0];
    expect((await send("DELETE", `/v1/tokens/${first?.id}`)).status).toBe(200);
    expect((await make()).status).toBe(200);
  });

  test("a token that is gone cannot be revoked again", async () => {
    const id = (await make()).body.data.id;
    await send("DELETE", `/v1/tokens/${id}`);
    const again = await send("DELETE", `/v1/tokens/${id}`);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("TOKEN_NOT_FOUND");
  });

  test("the seeded tokens include one expiring and one expired", async () => {
    resetState(today);
    const states = (await send("GET", "/v1/tokens")).body.data.items.map((each) => each.state);
    expect(states).toContain("expiring");
    expect(states).toContain("expired");
    expect(states).toContain("active");
  });
});
