import { MonthInsight } from "@nabom/domain";
import { definePort, InputInvalid, StoreFailed } from "@nabom/kernel";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS } from "./operation-errors.ts";

/** The numbers of a month and the lists behind them. See {@link InsightSpec}. */
export const Insight = MonthInsight;
export type Insight = typeof Insight.Type;

/**
 * The `insight` plugin's port: the numbers of a month (the plans, the routines, the moods) and the moments, computed
 * every time they are read from what is left (ADR 0005). It keeps nothing, so a record made late changes the month it
 * belongs to. Every answer counts and none judges: there is no percentage, no streak, no "all done".
 *
 * `QUERY /v1/insights` takes `{ where, sort, include }`:
 * - `where.asOf` is required: the day the numbers are as of, which is today. A plan whose day has not come is not in them.
 * - `where.month` is one month (`$eq`), some (`$in`) or a range (`$gte`/`$lte`, at most 24 months wide).
 * - `where.hasMoments: true` keeps the months that have a day with a photo or a diary; with it `month` may be open on one
 *   side, so a screen reads "the month before" by `limit=1` and the cursor.
 * - `include` adds `routines` (the occurrences and stickers of each routine), `moods` (the days of each emotion, the top
 *   one), `photos` (the latest three of the month) and `moments` (the cards of the month's days).
 * A month is made of `planned`, `done`, `open`, `recovered` and `bonus` always.
 */
export const InsightSpec = definePort("insight/Insight", {
  version: 1,
  stability: "alpha",
  suite: "insight/Insight@1",
  collections: {
    insights: {
      id: Insight.fields.month,
      item: Insight,
      query: {
        where: {
          month: {
            type: "string",
            operators: ["$eq", "$in", "$lt", "$lte", "$gt", "$gte"],
          },
          asOf: { type: "date", operators: ["$eq"] },
          hasMoments: { type: "boolean", operators: ["$eq"] },
        },
        sort: ["month"],
        include: ["routines", "moods", "photos", "moments"],
        maxLimit: 12,
      },
      operations: {
        list: {
          effect: "read",
          schemaVersion: "1.0",
          idempotency: "none",
          key: "none",
          completion: "now",
          audience: ["member"],
          surfaces: ["http", "cli", "mcp"],
          summary:
            "Read the numbers of months as of a day: the plans, and with `include` the routines, the moods, the photos and the moments",
          errors: [...AUTH_ERRORS, QueryInvalid, InputInvalid, StoreFailed],
          examples: [],
        },
      },
    },
  },
});
