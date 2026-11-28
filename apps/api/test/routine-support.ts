import {
  type JournalFact,
  type RestRow,
  type RoutineState,
  replayRoutines,
  type StickerState,
} from "@nabom/domain";
import { Result } from "effect";
import { expect } from "vite-plus/test";
import { FIXED_NOW, setNow, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, type person, TODAY, uuid7 } from "./support.ts";

let started: StartedApi | undefined;

/** The app in process, set by each test file's beforeAll. */
export const useApi = (api: StartedApi): void => {
  started = api;
};

export const theApi = (): StartedApi => {
  if (started === undefined) throw new Error("the test's app is not started");
  return started;
};

export type Person = Awaited<ReturnType<typeof person>>;

export const MON_WED_FRI = [1, 3, 5];
export const TUE_THU = [2, 4];
export const DAY_MS = 24 * 60 * 60 * 1000;

export const routineId = (): string => `rtn_${uuid7()}`;
export const stickerId = (): string => `stk_${uuid7()}`;
export const restId = (): string => `rst_${uuid7()}`;

export const make = async (p: Person, name: string, days: ReadonlyArray<number>, daysAgo = 0) => {
  setNow(FIXED_NOW - daysAgo * DAY_MS);
  const today = new Date(FIXED_NOW - daysAgo * DAY_MS).toISOString().slice(0, 10);
  const id = routineId();
  const made = await as(theApi(), p.cookie).write("POST", "/v1/routines", {
    id,
    name,
    color: "green",
    days,
    today,
  });
  setNow(FIXED_NOW);
  expect(made.status).toBe(200);
  return id;
};

export const stick = (p: Person, routine: string, on: string, id = stickerId(), today = TODAY) =>
  as(theApi(), p.cookie).write("POST", "/v1/stickers", { id, routineId: routine, on, today });

export const routinesOf = async (p: Person): Promise<Array<RoutineState>> =>
  (await as(theApi(), p.cookie).get("/v1/routines")).body.data.items;
export const restsOf = async (p: Person): Promise<Array<RestRow>> =>
  (await as(theApi(), p.cookie).get("/v1/rest-periods")).body.data.items;
export const stickersOf = async (p: Person): Promise<Array<StickerState>> =>
  (await as(theApi(), p.cookie).query("/v1/stickers", {})).body.data.items;

/** Folding the person's journal from its first event gives the rows the projection holds (ADR 0004 decision 7). */
export const expectFoldIsProjection = async (p: Person) => {
  const facts = (
    await theApi()
      .db.prepare(
        "SELECT type, subject_kind AS subjectKind, subject_id AS subjectId, occurred_at AS occurredAt, cause, payload FROM journal WHERE owner = ? AND module = 'routine' ORDER BY seq",
      )
      .bind(p.id)
      .all<{
        type: string;
        subjectKind: string;
        subjectId: string;
        occurredAt: string | null;
        cause: string | null;
        payload: string;
      }>()
  ).results.map((row): JournalFact => ({
    ...row,
    occurredAt: row.occurredAt ?? undefined,
    cause: row.cause ?? undefined,
  }));
  const world = replayRoutines(facts);
  if (Result.isFailure(world)) throw new Error(world.failure);
  const byId = <V extends { id: string }>(list: Array<V>) =>
    list.sort((a, b) => (a.id < b.id ? -1 : 1));
  expect(byId([...world.success.routines.values()])).toEqual(byId(await routinesOf(p)));
  expect(byId([...world.success.stickers.values()])).toEqual(byId(await stickersOf(p)));
  const rowKey = (row: RestRow) => `${row.restId}/${row.routineId}`;
  const sortRows = (list: Array<RestRow>) => list.sort((a, b) => (rowKey(a) < rowKey(b) ? -1 : 1));
  expect(sortRows([...world.success.rests.values()])).toEqual(sortRows(await restsOf(p)));
};

export const rest = (
  p: Person,
  routines: ReadonlyArray<string>,
  body: Record<string, unknown>,
  id = restId(),
) =>
  as(theApi(), p.cookie).write("POST", "/v1/rest-periods", { id, routines, today: TODAY, ...body });
