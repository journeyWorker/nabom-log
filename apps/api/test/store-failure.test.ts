import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, MONTH, person } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

describe("when the store fails", () => {
  test("app.failure.01: the person is told in a fixed sentence with no SQL, and the cause is in the log with the id of the request and the operation, as an error", async () => {
    const p = await person(api, boss, "sf1");
    const lines: string[] = [];
    const log = vi.spyOn(console, "log").mockImplementation((line: unknown) => {
      lines.push(typeof line === "string" ? line : "");
    });
    // the table of the plans is not there for a moment: what the store would say is its own words, SQL and all
    await api.db.exec("ALTER TABLE plan_items RENAME TO plan_items_away");
    let answer: Awaited<ReturnType<ReturnType<typeof as>["query"]>>;
    try {
      answer = await as(api, p.cookie).query("/v1/plan-items", MONTH);
    } finally {
      await api.db.exec("ALTER TABLE plan_items_away RENAME TO plan_items");
      log.mockRestore();
    }
    expect(answer.status).toBe(500);
    expect(answer.body.error.code).toBe("STORE_FAILED");
    expect(answer.body.error.message).not.toMatch(/plan_items|SELECT|D1_ERROR|no such table/i);
    expect(answer.body.error.message.length).toBeGreaterThan(10);
    const logged = lines
      .map((line) => {
        try {
          return JSON.parse(line) as {
            level?: string;
            cause?: string;
            annotations?: Record<string, string>;
          };
        } catch {
          return undefined;
        }
      })
      .filter((line) => line?.level === "ERROR" && line.annotations?.["request_id"] !== undefined);
    expect(logged).toHaveLength(1);
    expect(logged[0]?.annotations).toMatchObject({
      request_id: answer.body.meta.requestId,
      operation: "plan-items.list",
    });
    expect(logged[0]?.cause).toMatch(/plan_items/);
    // the store is back: the same read answers
    expect((await as(api, p.cookie).query("/v1/plan-items", MONTH)).status).toBe(200);
  });
});
