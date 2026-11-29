import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import {
  FIXED_NOW,
  setNow,
  signInAs,
  startApi,
  type StartedApi,
} from "../../../tools/test-support/api.ts";
import { as, itemId, MONTH, person, TODAY, uuid7 } from "./support.ts";

/**
 * A device that was offline writes with the day it was when it wrote (`today`) and the key it made then; the answer
 * comes when it is back, days later. Each test sets the server's clock to the moment the device wrote, writes there with
 * a key made at that moment, and sets the clock back to the server's now (`TODAY`, the 25th) for what arrives late.
 */
let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const DAY_MS = 24 * 60 * 60 * 1000;
/** The day the device wrote on, `ago` days before the server's today, and the moment of its noon (UTC 03:00 is noon in Korea). */
const dayAgo = (ago: number): string =>
  new Date(FIXED_NOW - ago * DAY_MS).toISOString().slice(0, 10);
const noonAgo = (ago: number): number => FIXED_NOW - ago * DAY_MS;

/** Runs `write` with the server's clock at the device's moment, then puts the clock back. */
const when = async <A>(ago: number, write: () => Promise<A>): Promise<A> => {
  setNow(noonAgo(ago));
  try {
    return await write();
  } finally {
    setNow(FIXED_NOW);
  }
};

interface Item {
  id: string;
  outcome: string;
  placement: { kind: string; on?: string };
  doneOn?: string;
  early?: boolean;
  movedTo?: { kind: string; on?: string };
}

/** Why a plan item conflict was refused: what a screen picks its sentence by. */
const reasonOf = (reply: {
  readonly body: {
    readonly error: { readonly code: string; readonly details?: { readonly reason: string } };
  };
}) => reply.body.error.details?.reason;

const items = async (cookie: string): Promise<Array<Item>> =>
  (await as(api, cookie).query("/v1/plan-items", MONTH)).body.data.items;

describe("a device that comes back after days offline", () => {
  test("offline.return.01: what it wrote on the days it was offline is taken, on those days: a line, a diary, an emotion and a plan done", async () => {
    const p = await person(api, boss, "off1");
    const ago = 3;
    const day = dayAgo(ago);
    const id = itemId();
    await when(5, () =>
      as(api, p.cookie).write("POST", "/v1/plan-items", {
        id,
        title: "책 반납",
        placement: { kind: "date", on: day },
      }),
    );
    const emotion = `emo_${uuid7()}`;
    const done = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${id}/complete`,
      { today: day },
      uuid7(noonAgo(ago)),
    );
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ outcome: "done", doneOn: day });
    expect(done.body.data.early).not.toBe(true);
    const line = await as(api, p.cookie).write(
      "POST",
      `/v1/days/${day}/line`,
      { text: "오프라인에서 적은 한 줄", today: day },
      uuid7(noonAgo(ago)),
    );
    expect(line.status).toBe(200);
    const diary = await as(api, p.cookie).write(
      "POST",
      `/v1/days/${day}/diary`,
      { text: "길게 적은 일기", today: day },
      uuid7(noonAgo(ago)),
    );
    expect(diary.status).toBe(200);
    const made = await as(api, p.cookie).write(
      "POST",
      "/v1/emotions",
      { id: emotion, name: "차분", emoji: "🙂", today: day },
      uuid7(noonAgo(ago)),
    );
    expect(made.status).toBe(200);
    const mood = await as(api, p.cookie).write(
      "POST",
      `/v1/days/${day}/mood`,
      { emotionId: emotion, today: day },
      uuid7(noonAgo(ago)),
    );
    expect(mood.status).toBe(200);
  });

  test("offline.return.02: a write the server already took is answered the same however late it is sent again", async () => {
    const p = await person(api, boss, "off2");
    const day = dayAgo(5);
    const key = uuid7(noonAgo(5));
    const body = { text: "한 번만 적힌다", today: day };
    const first = await when(5, () =>
      as(api, p.cookie).write("POST", `/v1/days/${day}/line`, body, key),
    );
    expect(first.status).toBe(200);
    // the answer never reached the device: it sends the same write again when it is back, five days on
    const again = await as(api, p.cookie).write("POST", `/v1/days/${day}/line`, body, key);
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual(first.body.data);
  });

  test("offline.return.03: a postponement and the done of what it made, written on two offline days, make the chain and the done day they would have made at the time", async () => {
    const p = await person(api, boss, "off3");
    const first = itemId();
    const second = itemId();
    await when(5, () =>
      as(api, p.cookie).write("POST", "/v1/plan-items", {
        id: first,
        title: "미룰 일",
        placement: { kind: "date", on: dayAgo(4) },
      }),
    );
    // on the 21st (four days ago) the device postponed it a day, on the 22nd it did the plan it made
    const moved = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${first}/move`,
      { newId: second, to: { kind: "date", on: dayAgo(3) }, today: dayAgo(4) },
      uuid7(noonAgo(4)),
    );
    expect(moved.status).toBe(200);
    const done = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${second}/complete`,
      { today: dayAgo(3) },
      uuid7(noonAgo(3)),
    );
    expect(done.status).toBe(200);
    const rows = await items(p.cookie);
    expect(rows.find((each) => each.id === first)).toMatchObject({
      outcome: "open",
      movedTo: { kind: "date", on: dayAgo(3) },
    });
    const last = rows.find((each) => each.id === second);
    expect(last).toMatchObject({ outcome: "done", doneOn: dayAgo(3) });
    expect(last?.early).not.toBe(true);
    // the month holds the plan once, on the day it was done: the postponement did not count it twice
    expect(rows.filter((each) => each.outcome === "done")).toHaveLength(1);
  });

  test("offline.return.04: a write that was kept while the server learnt of something later is refused by the rule and changes nothing", async () => {
    const p = await person(api, boss, "off4");
    const id = itemId();
    await when(5, () =>
      as(api, p.cookie).write("POST", "/v1/plan-items", {
        id,
        title: "다른 기기에서 끝낸 일",
        placement: { kind: "date", on: dayAgo(3) },
      }),
    );
    // another device did it on the 24th, online
    const doneThere = await when(1, () =>
      as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, { today: dayAgo(1) }),
    );
    expect(doneThere.status).toBe(200);
    // this device, offline, had postponed it on the 22nd
    const late = await as(api, p.cookie).write(
      "POST",
      `/v1/plan-items/${id}/move`,
      { newId: itemId(), to: { kind: "date", on: dayAgo(2) }, today: dayAgo(3) },
      uuid7(noonAgo(3)),
    );
    expect(late.status).toBe(409);
    expect(reasonOf(late)).toBe("done");
    const rows = await items(p.cookie);
    expect(rows.filter((each) => each.placement.on === dayAgo(2))).toEqual([]);
    expect(rows.find((each) => each.id === id)).toMatchObject({
      outcome: "done",
      // a plan whose day had passed is done on its own day: the other device's done stands
      doneOn: dayAgo(3),
    });
  });

  test("offline.return.05: what only today may do is judged by the day the device wrote on: a sticker for a day after it is refused, for that day it is taken", async () => {
    const p = await person(api, boss, "off5");
    const routine = `rtn_${uuid7()}`;
    await when(6, () =>
      as(api, p.cookie).write("POST", "/v1/routines", {
        id: routine,
        name: "책 읽기",
        color: "green",
        days: [0, 1, 2, 3, 4, 5, 6],
        today: dayAgo(6),
      }),
    );
    const written = dayAgo(3);
    const ahead = await as(api, p.cookie).write(
      "POST",
      "/v1/stickers",
      { id: `stk_${uuid7()}`, routineId: routine, on: dayAgo(2), today: written },
      uuid7(noonAgo(3)),
    );
    expect(ahead.status).toBe(400);
    const that = await as(api, p.cookie).write(
      "POST",
      "/v1/stickers",
      { id: `stk_${uuid7()}`, routineId: routine, on: written, today: written },
      uuid7(noonAgo(3)),
    );
    expect(that.status).toBe(200);
  });

  test("offline.return.06: a day ahead of the server's is still refused: that is a clock that is wrong, not an offline device", async () => {
    const p = await person(api, boss, "off6");
    const refused = await as(api, p.cookie).write("POST", `/v1/days/${TODAY}/line`, {
      text: "미래",
      today: new Date(FIXED_NOW + 3 * DAY_MS).toISOString().slice(0, 10),
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/today" });
  });
});
