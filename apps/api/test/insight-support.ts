import { FIXED_NOW, setNow, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, TODAY } from "./support.ts";

export type Who = { readonly id: string; readonly cookie: string };

/** The server's clock at a day (03:00 UTC), for what a device did then: a postponement is made on the day it was pressed. */
export const atDay = async <A>(day: string, run: () => Promise<A>): Promise<A> => {
  const [year, month, date] = day.split("-").map(Number);
  setNow(Date.UTC(year ?? 0, (month ?? 1) - 1, date ?? 1, 3, 0, 0));
  try {
    return await run();
  } finally {
    setNow(FIXED_NOW);
  }
};

export interface Numbers {
  readonly month: string;
  readonly asOf: string;
  readonly planned: number;
  readonly done: number;
  readonly open: number;
  readonly recovered: number;
  readonly bonus: number;
  readonly routines?: ReadonlyArray<{
    routineId: string;
    occurrences: number;
    stuck: number;
    done: number;
  }>;
  readonly moods?: ReadonlyArray<{ emotionId: string; days: number }>;
  readonly topMood?: string;
  readonly photos?: ReadonlyArray<{ id: string; day: string }>;
  readonly moments?: ReadonlyArray<{
    day: string;
    mood?: string;
    diaryLines?: ReadonlyArray<string>;
    line?: string;
    photos: ReadonlyArray<string>;
    photoOrders: ReadonlyArray<number>;
    morePhotos: number;
  }>;
}

export const plan = async (api: StartedApi, p: Who, on: string, title = "일정") => {
  const id = itemId();
  const made = await as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title,
    placement: { kind: "date", on },
  });
  if (made.status !== 200) throw new Error(`a plan was not made: ${JSON.stringify(made.body)}`);
  return id;
};

export const complete = (api: StartedApi, p: Who, id: string, today = TODAY) =>
  as(api, p.cookie).write("POST", `/v1/plan-items/${id}/complete`, { today });

export const postpone = (api: StartedApi, p: Who, id: string, to: string, today: string) =>
  as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
    newId: itemId(),
    to: { kind: "date", on: to },
    today,
  });

/** The months asked for, as of a day, with the blocks asked for. */
export const insights = async (
  api: StartedApi,
  p: Who,
  where: Record<string, unknown>,
  options: { include?: ReadonlyArray<string>; sort?: unknown; search?: string } = {},
) =>
  as(api, p.cookie).query(
    "/v1/insights",
    {
      where: { asOf: { $eq: TODAY }, ...where },
      ...(options.include === undefined ? {} : { include: options.include }),
      ...(options.sort === undefined ? {} : { sort: options.sort }),
    },
    options.search ?? "",
  );

/** One month. */
export const monthOf = async (
  api: StartedApi,
  p: Who,
  month: string,
  include: ReadonlyArray<string> = [],
): Promise<Numbers> => {
  const got = await insights(api, p, { month: { $eq: month } }, { include });
  if (got.status !== 200) throw new Error(`the month was not read: ${JSON.stringify(got.body)}`);
  const [found] = got.body.data.items;
  if (found === undefined) throw new Error(`no numbers for ${month}`);
  return found;
};
