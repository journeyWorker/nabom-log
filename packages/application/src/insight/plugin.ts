import {
  encodeCursor,
  type FilterNode,
  InsightSpec,
  parseQuery,
  QueryInvalid,
} from "@nabom/contract";
import {
  CARD_PHOTOS,
  isCalendarDate,
  isMonth,
  momentCards,
  type MonthInsight,
  monthsBetween,
  moodDistribution,
  planNumbers,
  recentPhotos,
  routineNumbers,
} from "@nabom/domain";
import { type Plugin, InputInvalid } from "@nabom/kernel";
import { Effect, Layer } from "effect";
import { Insight } from "../ports/insight.ts";
import { type InsightFacts, InsightReader, type MonthFacts } from "../ports/insight-reader.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { checkToday } from "../today.ts";

const registry = InsightSpec.collections.insights.query;

/** The most months a range may name: a month is several reads, and a range is a screen's worth. */
const MAX_RANGE = 24;

const refuse = (message: string, field: string, expected?: ReadonlyArray<string>) =>
  new QueryInvalid({ message, field, ...(expected === undefined ? {} : { expected }) });

/** What `where` asks for, field by field. The registry allows `$eq`, `$in` and the four orders of a month, and one `asOf`. */
interface Wanted {
  readonly eq: Array<string>;
  readonly in: Array<ReadonlyArray<string>>;
  lower?: { readonly month: string; readonly open: boolean };
  upper?: { readonly month: string; readonly open: boolean };
  asOf?: string;
  hasMoments?: boolean;
}

const strong = (a: string | undefined, b: string, pick: "max" | "min"): string =>
  a === undefined ? b : (pick === "max" ? a > b : a < b) ? a : b;

const readWanted = (node: FilterNode | undefined) =>
  Effect.gen(function* () {
    const wanted: Wanted = { eq: [], in: [] };
    const walk = (each: FilterNode): QueryInvalid | undefined => {
      switch (each.kind) {
        case "and":
          return each.nodes.map(walk).find((problem) => problem !== undefined);
        case "compare": {
          if (each.field === "asOf") {
            wanted.asOf = String(each.value);
            return undefined;
          }
          if (each.field === "hasMoments") {
            wanted.hasMoments = each.value === true;
            return undefined;
          }
          const month = String(each.value);
          if (!isMonth(month)) return refuse("a month is YYYY-MM", "/where/month");
          if (each.operator === "$eq") wanted.eq.push(month);
          else if (each.operator === "$gt" || each.operator === "$gte") {
            const open = each.operator === "$gt";
            const at = strong(wanted.lower?.month, month, "max");
            wanted.lower = { month: at, open: at === month ? open : (wanted.lower?.open ?? false) };
          } else if (each.operator === "$lt" || each.operator === "$lte") {
            const open = each.operator === "$lt";
            const at = strong(wanted.upper?.month, month, "min");
            wanted.upper = { month: at, open: at === month ? open : (wanted.upper?.open ?? false) };
          }
          return undefined;
        }
        case "member": {
          const months = each.values.map(String);
          if (!months.every(isMonth)) return refuse("a month is YYYY-MM", "/where/month");
          wanted.in.push(months);
          return undefined;
        }
        default:
          return refuse("where is a list of conditions on month, asOf and hasMoments", "/where");
      }
    };
    if (node !== undefined) {
      const problem = walk(node);
      if (problem !== undefined) return yield* problem;
    }
    return wanted;
  });

/** Whether a month is the one every condition on it asks for. */
const matches = (wanted: Wanted, month: string): boolean =>
  wanted.eq.every((each) => each === month) &&
  wanted.in.every((each) => each.includes(month)) &&
  (wanted.lower === undefined ||
    month > wanted.lower.month ||
    (!wanted.lower.open && month === wanted.lower.month)) &&
  (wanted.upper === undefined ||
    month < wanted.upper.month ||
    (!wanted.upper.open && month === wanted.upper.month));

/** The `insight` plugin: the numbers of months, computed each time they are read. */
export const insight = (): Plugin<"insight", Insight, InsightReader | DayStarts> => ({
  id: "insight",
  ports: [{ spec: InsightSpec, tag: Insight }],
  layer: Layer.effect(
    Insight,
    Effect.gen(function* () {
      const reader = yield* InsightReader;
      const days = yield* DayStarts;

      /** The months a query asks for, in the order it asked, after the cursor. */
      const monthsOf = Effect.fn("Insight.months")(function* (owner: string, wanted: Wanted) {
        if (wanted.hasMoments === true)
          return (yield* reader.monthsWithMoments(owner, {
            ...(wanted.lower === undefined ? {} : { from: wanted.lower.month }),
            ...(wanted.upper === undefined ? {} : { to: wanted.upper.month }),
          })).filter((month) => matches(wanted, month));
        const named = wanted.eq[0] !== undefined ? wanted.eq : wanted.in[0];
        if (named !== undefined) return named.filter((month) => matches(wanted, month));
        if (wanted.lower === undefined || wanted.upper === undefined)
          return yield* refuse(
            "name the months: month $eq or $in, or both a lower and an upper bound",
            "/where/month",
            ["$eq", "$in", "$gte", "$lte"],
          );
        const range = monthsBetween(wanted.lower.month, wanted.upper.month).filter((month) =>
          matches(wanted, month),
        );
        if (range.length > MAX_RANGE)
          return yield* refuse(`a range is at most ${MAX_RANGE} months`, "/where/month");
        return range;
      });

      /** The numbers of one month from what was read for the page: only the blocks asked for are added. */
      const monthOf = (
        facts: InsightFacts,
        month: MonthFacts,
        asOf: string,
        include: ReadonlyArray<string>,
      ): MonthInsight => {
        let result: MonthInsight = {
          month: month.month,
          asOf,
          ...planNumbers({ month: month.month, asOf, ...month.plan }),
        };
        if (include.includes("routines"))
          result = {
            ...result,
            routines: routineNumbers(
              facts.routines.routines,
              facts.routines.rests,
              month.plan.stickers,
              month.month,
              asOf,
            ),
          };
        if (include.includes("moods")) {
          const { moods, topMood } = moodDistribution(month.moodCounts, facts.emotionOrder);
          result = { ...result, moods, ...(topMood === undefined ? {} : { topMood }) };
        }
        if (include.includes("photos"))
          result = { ...result, photos: recentPhotos(month.latestPhotos, CARD_PHOTOS) };
        if (include.includes("moments"))
          result = {
            ...result,
            moments: momentCards(month.moments.days, month.moments.photos),
          };
        return result;
      };

      return Insight.of({
        "insights.list": Effect.fn("Insight.list")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(registry, {
              ...input,
              sort: input.sort ?? [{ field: "month", dir: "asc" }],
            }),
          );
          const wanted = yield* readWanted(parsed.filter);
          if (wanted.asOf === undefined)
            return yield* refuse("asOf is required: the day the numbers are as of", "/where/asOf");
          if (!isCalendarDate(wanted.asOf))
            return yield* refuse("asOf is a day YYYY-MM-DD", "/where/asOf");
          yield* checkToday(days, call.principal.id, wanted.asOf).pipe(
            Effect.catchTag("InputInvalid", (failure) =>
              Effect.fail(
                new InputInvalid({
                  message: failure.message,
                  field: "/where/asOf",
                  ...(failure.hint === undefined ? {} : { hint: failure.hint }),
                }),
              ),
            ),
          );
          const descending = parsed.sort[0]?.direction === "desc";
          const named = yield* monthsOf(call.principal.id, wanted);
          const ordered = named.toSorted();
          const sorted = descending ? ordered.toReversed() : ordered;
          const after = parsed.after?.[0];
          const rest =
            typeof after !== "string"
              ? sorted
              : sorted.filter((month) => (descending ? month < after : month > after));
          const page = rest.slice(0, parsed.limit);
          const include = input.include ?? [];
          // one read for the whole page: each round trip to the store costs what the network does, not what the query does
          const facts = yield* reader.read(call.principal.id, page, {
            routines: include.includes("routines"),
            moods: include.includes("moods"),
            photos: include.includes("photos"),
            moments: include.includes("moments"),
          });
          const items = facts.months.map((month) =>
            monthOf(facts, month, wanted.asOf ?? "", include),
          );
          const last = page.at(-1);
          if (rest.length <= parsed.limit || last === undefined) return { items };
          return { items, nextCursor: encodeCursor(parsed.digest, [last, last]) };
        }),
      });
    }),
  ),
});
