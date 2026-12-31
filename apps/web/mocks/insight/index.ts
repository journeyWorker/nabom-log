/**
 * The mock of the `insight` plugin: `QUERY /v1/insights`, computed on every read from the schedule, routine and record
 * rows with the pure functions of `@nabom/domain`, assembled as `packages/application/src/insight/plugin.ts` assembles
 * them (which months, which blocks, the cursor). It keeps nothing: a record made late changes the month it belongs to.
 */
import {
  encodeCursor,
  failureParts,
  InsightSpec,
  parseQuery,
  type FilterNode,
} from "@nabom/contract";
import {
  CARD_PHOTOS,
  isCalendarDate,
  isMonth,
  momentCards,
  monthsBetween,
  moodDistribution,
  planNumbers,
  recentPhotos,
  routineNumbers,
  spanDays,
  todayIn,
  type MonthInsight,
} from "@nabom/domain";
import { Result } from "effect";
import { implement, type Implementation } from "../outcome.ts";
import { Failed } from "../schedule.ts";
import type { MockState } from "../types.ts";
import {
  emotionOrder,
  latestPhotos,
  momentFacts,
  monthsWithMoments,
  moodCounts,
  planFacts,
} from "./facts.ts";

const { query: registry, operations } = InsightSpec.collections.insights;

/** The most months a range may name. */
const MAX_RANGE = 24;

const refuse = (message: string, field: string, expected?: ReadonlyArray<string>): Failed =>
  new Failed({
    code: "QUERY_INVALID",
    message,
    field,
    ...(expected === undefined ? {} : { expected }),
  });

/** What `where` asks for, field by field. */
interface Wanted {
  readonly eq: Array<string>;
  readonly in: Array<ReadonlyArray<string>>;
  lower?: { readonly month: string; readonly open: boolean };
  upper?: { readonly month: string; readonly open: boolean };
  asOf?: string;
  hasMoments?: boolean;
}

const stronger = (a: string | undefined, b: string, pick: "max" | "min"): string =>
  a === undefined ? b : (pick === "max" ? a > b : a < b) ? a : b;

const readWanted = (node: FilterNode | undefined): Wanted => {
  const wanted: Wanted = { eq: [], in: [] };
  const walk = (each: FilterNode): void => {
    switch (each.kind) {
      case "and":
        each.nodes.forEach(walk);
        return;
      case "compare": {
        if (each.field === "asOf") {
          wanted.asOf = String(each.value);
          return;
        }
        if (each.field === "hasMoments") {
          wanted.hasMoments = each.value === true;
          return;
        }
        const month = String(each.value);
        if (!isMonth(month)) throw refuse("a month is YYYY-MM", "/where/month");
        if (each.operator === "$eq") wanted.eq.push(month);
        else if (each.operator === "$gt" || each.operator === "$gte") {
          const at = stronger(wanted.lower?.month, month, "max");
          wanted.lower = {
            month: at,
            open: at === month ? each.operator === "$gt" : (wanted.lower?.open ?? false),
          };
        } else if (each.operator === "$lt" || each.operator === "$lte") {
          const at = stronger(wanted.upper?.month, month, "min");
          wanted.upper = {
            month: at,
            open: at === month ? each.operator === "$lt" : (wanted.upper?.open ?? false),
          };
        }
        return;
      }
      case "member": {
        const months = each.values.map(String);
        if (!months.every(isMonth)) throw refuse("a month is YYYY-MM", "/where/month");
        wanted.in.push(months);
        return;
      }
      default:
        throw refuse("where is a list of conditions on month, asOf and hasMoments", "/where");
    }
  };
  if (node !== undefined) walk(node);
  return wanted;
};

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

/** The months a query asks for, in no order. */
const monthsOf = (state: MockState, wanted: Wanted): ReadonlyArray<string> => {
  if (wanted.hasMoments === true)
    return monthsWithMoments(state, {
      ...(wanted.lower === undefined ? {} : { from: wanted.lower.month }),
      ...(wanted.upper === undefined ? {} : { to: wanted.upper.month }),
    }).filter((month) => matches(wanted, month));
  const named = wanted.eq[0] !== undefined ? wanted.eq : wanted.in[0];
  if (named !== undefined) return named.filter((month) => matches(wanted, month));
  if (wanted.lower === undefined || wanted.upper === undefined)
    throw refuse(
      "name the months: month $eq or $in, or both a lower and an upper bound",
      "/where/month",
      ["$eq", "$in", "$gte", "$lte"],
    );
  const range = monthsBetween(wanted.lower.month, wanted.upper.month).filter((month) =>
    matches(wanted, month),
  );
  if (range.length > MAX_RANGE)
    throw refuse(`a range is at most ${MAX_RANGE} months`, "/where/month");
  return range;
};

const monthOf = (
  state: MockState,
  month: string,
  asOf: string,
  include: ReadonlyArray<string>,
): MonthInsight => {
  const facts = planFacts(state, month);
  let result: MonthInsight = { month, asOf, ...planNumbers({ month, asOf, ...facts }) };
  if (include.includes("routines"))
    result = {
      ...result,
      routines: routineNumbers(
        state.routine.routines,
        state.routine.rests,
        facts.stickers,
        month,
        asOf,
      ),
    };
  if (include.includes("moods")) {
    const { moods, topMood } = moodDistribution(moodCounts(state, month), emotionOrder(state));
    result = { ...result, moods, ...(topMood === undefined ? {} : { topMood }) };
  }
  if (include.includes("photos"))
    result = { ...result, photos: recentPhotos(latestPhotos(state, month), CARD_PHOTOS) };
  if (include.includes("moments")) {
    const moments = momentFacts(state, month);
    result = { ...result, moments: momentCards(moments.days, moments.photos) };
  }
  return result;
};

export const insightImplementations: Readonly<Record<string, Implementation>> = {
  "insights.list": implement(operations.list, (state, input) => {
    const parsed = parseQuery(registry, {
      ...input,
      sort: input.sort ?? [{ field: "month", dir: "asc" }],
    });
    if (Result.isFailure(parsed)) throw new Failed(failureParts(parsed.failure));
    const query = parsed.success;
    const wanted = readWanted(query.filter);
    if (wanted.asOf === undefined)
      throw refuse("asOf is required: the day the numbers are as of", "/where/asOf");
    if (!isCalendarDate(wanted.asOf)) throw refuse("asOf is a day YYYY-MM-DD", "/where/asOf");
    // the zones of the world are within a day of the server's UTC day: anything else is a wrong clock
    if (Math.abs(spanDays(todayIn("UTC", Date.now()), wanted.asOf)) > 1)
      throw new Failed({
        code: "INPUT_INVALID",
        message: "asOf is more than a day from the server's day: check the clock of the device",
        field: "/where/asOf",
        hint: "set the date and time of the device to automatic and send again",
      });
    const descending = query.sort[0]?.direction === "desc";
    const ordered = monthsOf(state, wanted).toSorted();
    const sorted = descending ? ordered.toReversed() : ordered;
    const after = query.after?.[0];
    const rest =
      typeof after !== "string"
        ? sorted
        : sorted.filter((month) => (descending ? month < after : month > after));
    const page = rest.slice(0, query.limit);
    const items = page.map((month) =>
      monthOf(state, month, wanted.asOf ?? "", input.include ?? []),
    );
    const last = page.at(-1);
    if (rest.length <= query.limit || last === undefined) return { data: { items } };
    return { data: { items, nextCursor: encodeCursor(query.digest, [last, last]) } };
  }),
};
