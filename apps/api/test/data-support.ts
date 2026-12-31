import { monthlyRrule } from "@nabom/domain";
import { FIXED_NOW, setNow, type StartedApi } from "../../../tools/test-support/api.ts";
import type { AnswerOf } from "./answers.ts";
import { atDay, complete, plan, postpone } from "./insight-support.ts";
import { cleanJpeg, photoId, upload } from "./record-support.ts";
import { as, type Body, copyRows, itemId, TODAY, uuid7 } from "./support.ts";

export type Who = { readonly id: string; readonly cookie: string };

export const exportId = (): string => `exp_${uuid7()}`;
export const importId = (): string => `imp_${uuid7()}`;

export const DAY_MS = 24 * 60 * 60 * 1000;

/** The server's clock moved to `ms`, for what a test does as of then; `FIXED_NOW` again after. */
export const clockAt = async <A>(ms: number, run: () => Promise<A>): Promise<A> => {
  setNow(ms);
  try {
    return await run();
  } finally {
    setNow(FIXED_NOW);
  }
};

export const requestExport = (api: StartedApi, p: Who, id = exportId()) =>
  as(api, p.cookie)
    .write("POST", "/v1/exports", { id })
    .then((reply) => ({ id, reply }));

/** An export asked for and made to the end: the bundle's text. */
export const exported = async (api: StartedApi, p: Who): Promise<{ id: string; text: string }> => {
  const { id } = await requestExport(api, p);
  await api.advanceAll();
  const got = await fetch(`${api.url}/v1/exports/${id}/bundle`, { headers: { cookie: p.cookie } });
  if (got.status !== 200) throw new Error(`the bundle was not received: ${got.status}`);
  return { id, text: await got.text() };
};

export const fileGet = (api: StartedApi, cookie: string | undefined, path: string) =>
  fetch(`${api.url}${path}`, { headers: cookie === undefined ? {} : { cookie } });

export const previewFile = async (
  api: StartedApi,
  cookie: string | undefined,
  text: string,
  id = importId(),
) => {
  const response = await fetch(`${api.url}/v1/imports?id=${id}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie === undefined ? {} : { cookie }) },
    body: text,
  });
  // the preview takes a file, so it is no operation of the contract; it answers the import as `imports.get` reads it
  const body = await response.json<Body<AnswerOf<"GET", "/v1/imports/{id}">>>();
  return { id, status: response.status, body };
};

export const applyFile = (
  api: StartedApi,
  p: Who,
  id: string,
  planDigest: string,
  extra: Record<string, unknown> = {},
) =>
  as(api, p.cookie).write("POST", `/v1/imports/${id}/apply`, {
    planDigest,
    today: TODAY,
    ...extra,
  });

/** Previews and restores a file into an account, to the end. */
export const restored = async (api: StartedApi, p: Who, text: string, confirm = true) => {
  const preview = await previewFile(api, p.cookie, text);
  if (preview.status !== 200)
    throw new Error(`the preview failed: ${JSON.stringify(preview.body)}`);
  const applied = await applyFile(
    api,
    p,
    preview.id,
    preview.body.data.planDigest,
    confirm ? { confirmOtherAccount: true } : {},
  );
  if (applied.status !== 200)
    throw new Error(`the restore failed: ${JSON.stringify(applied.body)}`);
  await api.advanceAll();
  return { id: preview.id, preview: preview.body.data, applied: applied.body.data };
};

/** An account with `count` plans on a day: one asked of the server, the rest copies of its event in the journal. */
export const manyPlans = async (api: StartedApi, p: Who, count: number) => {
  const first = await plan(api, p, "2026-11-10");
  const row = await api.db
    .prepare("SELECT * FROM journal WHERE owner = ? AND subject_id = ?")
    .bind(p.id, first)
    .first<Record<string, unknown> & { seq: number; payload: string }>();
  await copyRows(api, "journal", row, count - 1, (n) => {
    const id = itemId();
    return {
      seq: (row?.seq ?? 0) + n,
      id: `evt_${uuid7()}`,
      subject_id: id,
      payload: row?.payload.replaceAll(first, id),
    };
  });
};

/** An account with a history: a plan done, one postponed and done, one discarded, a repeat, a routine with a sticker, the record of days, a photo. */
export const seed = async (api: StartedApi, p: Who) => {
  const w = (method: "POST" | "PATCH" | "DELETE", path: string, body: unknown) =>
    as(api, p.cookie).write(method, path, body);
  const done = await plan(api, p, "2026-11-20", "끝낸 일");
  await complete(api, p, done);
  const chain = await plan(api, p, "2026-11-21", "미룬 일");
  const moved = await atDay("2026-11-21", () =>
    postpone(api, p, chain, "2026-11-24", "2026-11-21"),
  );
  await complete(api, p, moved.body.data.id);
  const gone = await plan(api, p, "2026-11-22", "지운 일");
  await w("DELETE", `/v1/plan-items/${gone}`, {});
  await w("POST", "/v1/plan-items", {
    id: `itm_${uuid7()}`,
    title: "언젠가 일",
    placement: { kind: "someday" },
  });
  const series = `ser_${uuid7()}`;
  await w("POST", "/v1/plan-series", {
    id: series,
    title: "매달 31일",
    rrule: monthlyRrule(31),
    start: "2026-10-01",
  });
  await w("POST", `/v1/plan-series/${series}/occurrences/2026-10-31/complete`, { today: TODAY });
  const routine = `rtn_${uuid7()}`;
  await atDay("2026-11-16", () =>
    w("POST", "/v1/routines", {
      id: routine,
      name: "운동",
      color: "green",
      days: [1, 3, 5],
      today: "2026-11-16",
    }),
  );
  await w("POST", "/v1/stickers", {
    id: `stk_${uuid7()}`,
    routineId: routine,
    on: "2026-11-16",
    today: TODAY,
  });
  const proud = "emo_00000000-0000-7000-8000-000000000001";
  await w("POST", "/v1/days/2026-11-20/mood", { emotionId: proud, today: TODAY });
  await w("POST", "/v1/days/2026-11-20/line", { text: "한 줄", today: TODAY });
  await w("POST", "/v1/days/2026-11-21/diary", { text: "일기 글\n둘째 줄", today: TODAY });
  await w("POST", "/v1/days/2026-12-24/memo", { text: "메모 글\n둘째 줄", today: TODAY });
  await w("POST", "/v1/emotions", {
    id: `emo_${uuid7()}`,
    name: "고마움",
    emoji: "🙏",
    today: TODAY,
  });
  const photo = photoId();
  await upload(api, p.cookie, photo, { image: cleanJpeg(100) });
  await w("POST", `/v1/photos/${photo}/attach`, { day: "2026-11-21", today: TODAY });
  return { done, chain, moved: moved.body.data.id, gone, series, routine, photo };
};

/** What the screens of an account read, so that two accounts can be compared: the same rows by id, whoever they belong to. */
export const screens = async (api: StartedApi, p: Who) => {
  const c = as(api, p.cookie);
  const items = (await c.query("/v1/plan-items", {}, "?limit=200")).body.data.items;
  const series = (await c.get("/v1/plan-series")).body.data.items;
  const occurrences = (
    await c.query("/v1/plan-series/expand", { from: "2026-10-01", to: "2026-12-31" })
  ).body.data.items;
  const routines = (await c.get("/v1/routines")).body.data.items;
  const stickers = (await c.query("/v1/stickers", {})).body.data.items;
  const days = (await c.query("/v1/days", {})).body.data.items;
  const emotions = (await c.get("/v1/emotions")).body.data.items;
  const photos = (await c.query("/v1/photos", {})).body.data.items;
  const insight = (
    await c.query("/v1/insights", {
      where: { month: { $eq: "2026-11" }, asOf: { $eq: TODAY } },
      include: ["routines", "moods"],
    })
  ).body.data.items;
  return { items, series, occurrences, routines, stickers, days, emotions, photos, insight };
};
