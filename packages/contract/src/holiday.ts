import { Day } from "@nabom/domain";
import { definePort, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS } from "./operation-errors.ts";

/**
 * A red day: the day and the name to show beside it. `id` is the day, a slash and the name: it is only what a cursor and
 * a list key on. A day with two holidays is two items.
 */
export const Holiday = Schema.Struct({
  id: Schema.String,
  on: Day,
  name: Schema.String,
});
export type Holiday = typeof Holiday.Type;

/**
 * The `holiday` plugin's port: the public holidays of South Korea, the days a calendar paints red. They are the same
 * for everyone, so the table is not a person's: the server takes it from Google's public holiday calendar once a day
 * (the Cron Trigger) and keeps what it has when a day's fetch fails.
 *
 * - Only the calendar's own holidays are in it (설명 `공휴일`: 선거일 and the substitute days too). The days that are only
 *   remembered (`기념일`: 식목일, 어버이날, 스승의날, 국군의날, 크리스마스 이브, 섣달 그믐날) are not.
 * - The server tidies the names, so no screen does: `새해첫날` is `새해 첫날`, and a substitute day is `대체공휴일` however
 *   the calendar wrote it (`쉬는 날 개천절`, `추석 (대체공휴일)`). Every other name is the calendar's own.
 * - A table the server could not get yet is an empty list, not an error: the calendar then paints Sundays only.
 * - A holiday plans nothing: no routine rests and no plan moves because of one.
 *
 * `QUERY /v1/holidays` takes `{ where, limit, after }`: `where.on` is a day (`$eq`) or a range (`$gte`, `$lte`, `$gt`,
 * `$lt`, `$in`), in the order of the day. The whole table is a few hundred rows, so one `limit: 500` is all of it.
 */
export const HolidaySpec = definePort("holiday/Holiday", {
  version: 1,
  stability: "alpha",
  suite: "holiday/Holiday@1",
  collections: {
    holidays: {
      id: Holiday.fields.id,
      item: Holiday,
      query: {
        where: {
          on: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte", "$in"] },
        },
        sort: ["on"],
        include: [],
        maxLimit: 500,
      },
      operations: {
        list: {
          effect: "read",
          schemaVersion: "1.0",
          idempotency: "none",
          key: "none",
          completion: "now",
          audience: ["member"],
          surfaces: ["http", "cli"],
          summary: "List the public holidays of South Korea, the red days, in the order of the day",
          errors: [...AUTH_ERRORS, QueryInvalid, InputInvalid, StoreFailed],
          examples: ['nabom holiday list --filter \'{"on":{"$gte":"2026-05-01"}}\' --json'],
        },
      },
    },
  },
});
