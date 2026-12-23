/**
 * The answer of a person's read says how far their journal had reached when the read was made (`meta.head`), as a
 * write's says where it ends after it (code review 2026.12.02-4, arch-024-01): a device orders the reads it keeps by it.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, inviteId, itemId, MONTH } from "./support.ts";

let api: StartedApi;
let boss: string;
let member: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
  await as(api, boss).write("POST", "/v1/invites", { id: inviteId(), email: "member@example.com" });
  member = await signInAs(api.db, { id: "usr_member", email: "member@example.com" });
});
afterAll(async () => {
  await api.close();
});

/** The end of a person's journal as the store has it. */
const journalEnd = async (owner: string): Promise<number> =>
  (
    await api.db
      .prepare("SELECT max(seq) AS head FROM journal WHERE owner = ?")
      .bind(owner)
      .first<{ head: number | null }>()
  )?.head ?? 0;

const add = (title: string) =>
  as(api, member).write("POST", "/v1/plan-items", {
    id: itemId(),
    title,
    placement: { kind: "date", on: "2026-11-26" },
  });

test("schedule.list-order.65: a person's read answers with the end of their journal when it was made, and has every write up to it; a read that is nobody's answers with none", async () => {
  const empty = await as(api, member).query("/v1/plan-items", MONTH);
  expect(empty.body.meta.head).toBe(await journalEnd("usr_member"));

  // another device writes: the next read says the journal went on, and has the write
  const written = await add("택배 찾기");
  const head = written.body.meta.head ?? 0;
  expect(head).toBeGreaterThan(empty.body.meta.head ?? 0);
  const read = await as(api, member).query("/v1/plan-items", MONTH);
  expect(read.body.meta.head).toBe(head);
  expect(read.body.data.items.map((item: { title: string }) => item.title)).toContain("택배 찾기");
  // every read of the person's says it, a GET too, and a read of another person says theirs
  expect((await as(api, member).get("/v1/whoami")).body.meta.head).toBe(head);
  expect((await as(api, boss).get("/v1/whoami")).body.meta.head).toBe(await journalEnd("usr_boss"));

  // a read that is nobody's has no journal
  const status = await as(api).get("/v1/status");
  expect(status.status).toBe(200);
  expect(status.body.meta.head).toBeUndefined();
});
