import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { FIXED_NOW, setNow, signInAs, type StartedApi } from "../../../tools/test-support/api.ts";
import type { FakeGithub } from "../../../tools/test-support/github.ts";
import { as, itemId, person, uuid7 } from "./support.ts";
import {
  context,
  feedbackId,
  listOf,
  resetClock,
  send,
  startWithGithub,
} from "./feedback-support.ts";

let api: StartedApi;
let github: FakeGithub;
let boss: string;
let mina: Awaited<ReturnType<typeof person>>;

const HOUR = 60 * 60 * 1000;

beforeAll(async () => {
  ({ api, github } = await startWithGithub());
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
  mina = await person(api, boss, "mina");
});
afterAll(async () => {
  await api.close();
});
beforeEach(() => {
  resetClock();
  github.down = false;
  github.answer = undefined;
  github.lose = false;
});

const rowOf = async (id: string) =>
  api.db
    .prepare(
      "SELECT kind, text, context, state, issue_number, issue_state, day FROM feedback WHERE id = ?",
    )
    .bind(id)
    .first<{
      kind: string;
      text: string;
      context: string;
      state: string;
      issue_number: number | null;
      issue_state: string | null;
      day: string;
    }>();

/** A report sent and filed as an issue, the way the runner does it. */
const sentAndFiled = async (over: Record<string, unknown> = {}) => {
  const sent = await send(api, mina.cookie, over);
  await api.fileFeedback(mina.id, sent.id);
  return sent;
};

describe("sending a report", () => {
  test("app.feedback.01: a report is taken with what the device sent, and the answer says it was sent", async () => {
    const before = api.started.length;
    const sent = await send(api, mina.cookie, {
      kind: "bug",
      text: "사진을 올리는데 계속 멈춰요\n두 번째 줄",
      context: context({ unsent: 3 }),
    });
    expect(sent.reply.status).toBe(200);
    expect(sent.reply.body.data).toMatchObject({
      id: sent.id,
      kind: "bug",
      firstLine: "사진을 올리는데 계속 멈춰요",
      state: "sent",
    });
    // what the server kept is what the device showed
    const row = await rowOf(sent.id);
    expect(row?.text).toBe("사진을 올리는데 계속 멈춰요\n두 번째 줄");
    expect(JSON.parse(row?.context ?? "{}")).toEqual(context({ unsent: 3 }));
    // the filing is handed to the durable runner, not done in the request
    expect(github.calls).not.toContain("POST /repos/owner/private-repo/issues");
    expect(api.started.slice(before).map((run) => run.params)).toEqual([
      { owner: mina.id, id: sent.id, kind: "feedback" },
    ]);
  });

  test("app.feedback.02: no text, no kind, or a context that could carry a sentence is refused with 400 and nothing is kept", async () => {
    const refused: Array<Record<string, unknown>> = [
      { text: "" },
      { text: "   \n " },
      { kind: undefined },
      { kind: "praise" },
      { context: context({ screen: "/day/2026-11-25" }) },
      { context: context({ screen: "/day/오늘 일정 병원" }) },
      { context: context({ failures: [{ code: "병원 가기", requestId: "x" }] }) },
      { context: context({ unsent: -1 }) },
      {
        context: context({
          failures: Array.from({ length: 6 }, () => ({ code: "STORE_FAILED", requestId: "r" })),
        }),
      },
    ];
    for (const over of refused) {
      const id = feedbackId();
      const sent = await send(api, mina.cookie, { id, ...over });
      expect(sent.reply.status, JSON.stringify(over)).toBe(400);
      expect(sent.reply.body.error.code).toBe("INPUT_INVALID");
      expect(await rowOf(id)).toBeNull();
    }
  });

  test("app.feedback.03: without a login, or without a key for the command, a report is refused", async () => {
    expect((await send(api, "")).reply.status).toBe(401);
    const noKey = await fetch(`${api.url}/v1/feedback-reports`, {
      method: "POST",
      headers: { cookie: mina.cookie, "content-type": "application/json" },
      body: JSON.stringify({ id: feedbackId(), kind: "idea", text: "x", context: context() }),
    });
    expect(noKey.status).toBe(400);
  });
});

describe("the issue", () => {
  test("app.feedback.04: a report becomes an issue titled by its kind and first line, labelled, with the marker and the context", async () => {
    const sent = await sentAndFiled({
      kind: "bug",
      text: "사진이 안 올라가요\n계속 돌기만 해요",
      context: context({ screen: "/day/$date/photo", unsent: 4 }),
    });
    expect(github.issues).toHaveLength(1);
    const [issue] = github.issues;
    expect(issue?.title).toBe("불편: 사진이 안 올라가요");
    expect(issue?.labels).toEqual(["from-app", "kind:bug"]);
    expect(issue?.body).toContain("계속 돌기만 해요");
    expect(issue?.body).toContain("/day/$date/photo");
    expect(issue?.body).toContain("올리지 못한 기록: 4건");
    expect(issue?.body).toContain("`PHOTO_INVALID` (req_0193a)");
    expect(issue?.body).toContain(`<!-- nabom-feedback:${sent.id} -->`);
    expect(issue?.body).toContain("사용자 A");
    const row = await rowOf(sent.id);
    expect(row).toMatchObject({ state: "filed", issue_number: issue?.number, issue_state: "open" });
    // the Worker is the one that is signed in to GitHub: the App's JWT first, then its installation token
    expect(github.calls[0]).toBe("POST /app/installations/7654321/access_tokens");
  });

  test("app.feedback.05: the same report sent twice, and a filing run twice or whose answer was lost, is one report and one issue", async () => {
    const id = feedbackId();
    const key = uuid7();
    const first = await send(api, mina.cookie, { id, text: "하나만 있으면 돼요" }, key);
    const again = await send(api, mina.cookie, { id, text: "하나만 있으면 돼요" }, key);
    const otherKey = await send(api, mina.cookie, { id, text: "하나만 있으면 돼요" });
    expect([first.reply.status, again.reply.status, otherKey.reply.status]).toEqual([
      200, 200, 200,
    ]);
    const kept = await api.db
      .prepare("SELECT count(*) AS n FROM feedback WHERE id = ?")
      .bind(id)
      .first<{ n: number }>();
    expect(kept?.n).toBe(1);
    // the issue is made but GitHub's answer is lost: the step fails, and the next run finds the issue by its marker
    github.lose = true;
    await expect(api.fileFeedback(mina.id, id)).rejects.toThrow();
    expect(github.issues.filter((issue) => issue.body.includes(id))).toHaveLength(1);
    await api.fileFeedback(mina.id, id);
    await api.fileFeedback(mina.id, id);
    expect(github.issues.filter((issue) => issue.body.includes(id))).toHaveLength(1);
    expect((await rowOf(id))?.state).toBe("filed");
  });

  test("app.feedback.05: filing is three steps: the issue is made and its number is the step's result, writing it needs no GitHub, and a kept number is not made again", async () => {
    const apart = await send(api, mina.cookie, { text: "단계를 나눈 제보" });
    const number = await api.fileIssue(mina.id, apart.id);
    expect(number).toBeTypeOf("number");
    // the issue exists and the report does not know yet: a failed write here is tried again alone
    expect((await rowOf(apart.id))?.state).toBe("received");
    const calls = github.calls.length;
    github.down = true;
    await api.keepIssue(mina.id, apart.id, number ?? 0);
    expect(await rowOf(apart.id)).toMatchObject({ state: "filed", issue_number: number });
    expect(await api.fileIssue(mina.id, apart.id)).toBe(number);
    expect(github.calls.length).toBe(calls);
    expect(github.issues.filter((issue) => issue.body.includes(apart.id))).toHaveLength(1);
  });

  test("app.feedback.06: nothing of the person's days or of the account is in an issue, only what they wrote and the context", async () => {
    const me = await person(api, boss, "nari");
    const title = "치과 예약 비밀일정";
    const added = await as(api, me.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title,
      placement: { kind: "date", on: "2026-11-25" },
    });
    const diary = "오늘은 아무에게도 말하지 않을 일기";
    const written = await as(api, me.cookie).write("POST", "/v1/days/2026-11-25/diary", {
      text: diary,
      today: "2026-11-25",
    });
    // the secrets exist: a check that finds nothing in an empty account proves nothing
    expect([added.status, written.status]).toEqual([200, 200]);
    await sentAndFiled2(me);
    const issue = github.issues.at(-1);
    for (const secret of [title, diary, "nari@example.com", me.id, "nari"])
      expect(`${issue?.title}\n${issue?.body}\n${issue?.labels.join(",")}`).not.toContain(secret);
  });
});

const sentAndFiled2 = async (who: Awaited<ReturnType<typeof person>>) => {
  const sent = await send(api, who.cookie, { text: "이 앱에서 제일 불편한 건 글자 크기예요" });
  await api.fileFeedback(who.id, sent.id);
  return sent;
};

describe("when GitHub cannot be reached", () => {
  test("app.feedback.07: a report sent while GitHub is down is taken, and becomes an issue when it comes back", async () => {
    github.down = true;
    const sent = await send(api, mina.cookie, { text: "GitHub가 안 될 때 보낸 제안" });
    expect(sent.reply.status).toBe(200);
    expect(sent.reply.body.data.state).toBe("sent");
    await expect(api.fileFeedback(mina.id, sent.id)).rejects.toThrow();
    expect((await rowOf(sent.id))?.state).toBe("received");
    github.down = false;
    await api.fileFeedback(mina.id, sent.id);
    expect(github.issues.some((issue) => issue.body.includes(sent.id))).toBe(true);
    const listed = (await listOf(api, mina.cookie)).body.data.items.find(
      (item: { id: string }) => item.id === sent.id,
    );
    expect(listed.state).toBe("delivered");
  });

  test("app.feedback.08: when the runner gives up the report stays and reads as sent, and the Cron starts it again a day later", async () => {
    github.down = true;
    const sent = await send(api, mina.cookie, { text: "끝내 못 올린 제보" });
    await expect(api.fileFeedback(mina.id, sent.id)).rejects.toThrow();
    await api.failFeedback(mina.id, sent.id, "GitHub did not answer");
    expect(await rowOf(sent.id)).toMatchObject({ state: "failed", issue_number: null });
    const listed = (await listOf(api, mina.cookie)).body.data.items.find(
      (item: { id: string }) => item.id === sent.id,
    );
    expect(listed.state).toBe("sent");
    // the same morning it is left alone; a day later it is started again
    const before = api.started.length;
    setNow(FIXED_NOW + HOUR);
    await api.resumeFeedback();
    expect(api.started.length).toBe(before);
    setNow(FIXED_NOW + 24 * HOUR);
    await api.resumeFeedback();
    expect(api.started.slice(before).map((run) => run.params.id)).toContain(sent.id);
    github.down = false;
    await api.fileFeedback(mina.id, sent.id);
    expect((await rowOf(sent.id))?.state).toBe("filed");
  });
});

describe("the list of what was sent", () => {
  test("app.feedback.09: reports come newest first, an open issue reads as delivered and a closed one as done", async () => {
    const who = await person(api, boss, "list");
    const open = await send(api, who.cookie, { text: "열려 있는 제안" });
    setNow(FIXED_NOW + 1000);
    const closed = await send(api, who.cookie, { text: "닫힌 제안" });
    setNow(FIXED_NOW + 2000);
    const waiting = await send(api, who.cookie, { text: "아직 올라가지 않은 제안" });
    await api.fileFeedback(who.id, open.id);
    await api.fileFeedback(who.id, closed.id);
    const issue = github.issues.find((each) => each.body.includes(closed.id));
    if (issue !== undefined) issue.state = "closed";
    const reply = await listOf(api, who.cookie);
    expect(reply.status).toBe(200);
    expect(
      reply.body.data.items.map((item: { id: string; state: string; firstLine: string }) => [
        item.firstLine,
        item.state,
      ]),
    ).toEqual([
      ["아직 올라가지 않은 제안", "sent"],
      ["닫힌 제안", "done"],
      ["열려 있는 제안", "delivered"],
    ]);
    expect(waiting.id).toBe(reply.body.data.items[0].id);
    // a closed issue is not asked about again
    const calls = github.calls.length;
    await listOf(api, who.cookie);
    expect(github.calls.slice(calls).filter((call) => call.includes("/issues/"))).toHaveLength(1);
  });

  test("app.feedback.10: when GitHub cannot be read the list shows the last known state and why it could not be read", async () => {
    const who = await person(api, boss, "stale");
    const sent = await sentAndFiled2(who);
    github.down = true;
    const unreachable = (await listOf(api, who.cookie)).body.data.items[0];
    expect(unreachable).toMatchObject({ id: sent.id, state: "delivered", unread: "unreachable" });
    github.down = false;
    github.answer = 404;
    const refused = (await listOf(api, who.cookie)).body.data.items[0];
    expect(refused).toMatchObject({ id: sent.id, state: "delivered", unread: "refused" });
    github.answer = undefined;
    const read = (await listOf(api, who.cookie)).body.data.items[0];
    expect(read.unread).toBeUndefined();
  });

  test("app.feedback.11: another person's reports are not in the list, and without a login there is no list", async () => {
    const one = await person(api, boss, "one");
    const two = await person(api, boss, "two");
    await send(api, one.cookie, { text: "일의 제안" });
    expect((await listOf(api, two.cookie)).body.data.items).toEqual([]);
    expect((await listOf(api, one.cookie)).body.data.items).toHaveLength(1);
    expect((await listOf(api, "")).status).toBe(401);
  });
});

describe("the guard", () => {
  test("app.feedback.12: the 101st report of a day is refused for good, the next day of the person (it begins at six, D65) takes it, and other people are not touched", async () => {
    const who = await person(api, boss, "loop");
    const other = await person(api, boss, "calm");
    for (let n = 0; n < 100; n += 1) {
      const { reply } = await send(api, who.cookie, { text: `제안 ${n}` });
      expect(reply.status).toBe(200);
    }
    const over = await send(api, who.cookie, { text: "백한 번째" });
    expect(over.reply.status).toBe(429);
    expect(over.reply.body.error).toMatchObject({
      code: "FEEDBACK_COUNT_TOO_LARGE",
      retryable: false,
    });
    expect(await rowOf(over.id)).toBeNull();
    const raw = await fetch(`${api.url}/v1/feedback-reports`, {
      method: "POST",
      headers: {
        cookie: who.cookie,
        "content-type": "application/json",
        "idempotency-key": uuid7(),
      },
      body: JSON.stringify({ id: feedbackId(), kind: "idea", text: "또", context: context() }),
    });
    expect(raw.status).toBe(429);
    expect(raw.headers.get("retry-after")).toBeNull();
    expect((await send(api, other.cookie, { text: "다른 사람" })).reply.status).toBe(200);
    // a person's day begins at six unless they chose another hour: 2026-11-26 05:59 in Seoul is still the same day
    setNow(Date.UTC(2026, 10, 25, 20, 59, 59));
    expect((await send(api, who.cookie, { text: "아직 오늘" })).reply.status).toBe(429);
    // ... and at six it is the next
    setNow(Date.UTC(2026, 10, 25, 21, 0, 0));
    expect((await send(api, who.cookie, { text: "하루가 시작됐어요" })).reply.status).toBe(200);
  });
});

describe("a server without GitHub", () => {
  test("app.feedback.13: a server with no credentials for GitHub answers 503 with Retry-After and keeps nothing", async () => {
    const { startApi } = await import("../../../tools/test-support/api.ts");
    const bare = await startApi();
    try {
      const cookie = await signInAs(bare.db, { id: "usr_boss", email: "boss@example.com" });
      const id = feedbackId();
      const response = await fetch(`${bare.url}/v1/feedback-reports`, {
        method: "POST",
        headers: {
          cookie,
          "content-type": "application/json",
          "idempotency-key": uuid7(),
        },
        body: JSON.stringify({ id, kind: "idea", text: "받을 수 없을 때", context: context() }),
      });
      expect(response.status).toBe(503);
      expect(response.headers.get("retry-after")).not.toBeNull();
      expect(
        (await response.json<{ error: { code: string; retryable: boolean } }>()).error,
      ).toMatchObject({
        code: "FEEDBACK_UNAVAILABLE",
        retryable: true,
      });
      const kept = await bare.db
        .prepare("SELECT count(*) AS n FROM feedback")
        .first<{ n: number }>();
      expect(kept?.n).toBe(0);
    } finally {
      await bare.close();
    }
  });
});
