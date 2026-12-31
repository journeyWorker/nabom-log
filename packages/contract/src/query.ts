/**
 * The read contract of every `list`: one object `{ where, sort, include }`, MongoDB's grammar for `where`, and the
 * paging of the URL (`limit`, `cursor`). The server, the web and the CLI use this one parser. The collection's
 * registry says which fields, operators and sort keys exist; anything else is refused with `QUERY_INVALID` and the
 * JSON pointer of the problem. It is never ignored: ignoring a condition would widen the answer.
 *
 * `$eq $ne $lt $lte $gt $gte $in $nin $exists $contains $startsWith`, and `$and $or $not`. A bare value is `$eq`.
 * There is no `$regex`, no `$where`, no raw SQL; values reach the store as bound parameters.
 */
import { isCalendarDate } from "@nabom/domain";
import type { QueryOperator, QueryRegistry } from "@nabom/kernel";
import { Formatter, Hash, Result, Schema } from "effect";
import * as Base64Url from "effect/encoding/Base64Url";
import { QueryInvalid } from "./failures.ts";
import { isRecord } from "./guards.ts";

export type Scalar = string | number | boolean;

export type FilterNode =
  | {
      readonly kind: "compare";
      readonly field: string;
      readonly operator:
        | "$eq"
        | "$ne"
        | "$lt"
        | "$lte"
        | "$gt"
        | "$gte"
        | "$contains"
        | "$startsWith";
      readonly value: Scalar;
    }
  | {
      readonly kind: "member";
      readonly field: string;
      readonly operator: "$in" | "$nin";
      readonly values: ReadonlyArray<Scalar>;
    }
  | { readonly kind: "exists"; readonly field: string; readonly exists: boolean }
  | { readonly kind: "and" | "or"; readonly nodes: ReadonlyArray<FilterNode> }
  | { readonly kind: "not"; readonly node: FilterNode };

export interface SortKey {
  readonly field: string;
  readonly direction: "asc" | "desc";
}

/** One page of a list as a client reads it: the items and, when there are more, the cursor of the next page. No total is promised. */
export interface Page<Item> {
  readonly items: ReadonlyArray<Item>;
  readonly nextCursor?: string;
}

/** A request the registry allowed. `sort` is what was asked; a store adds the item's id last for a stable order. */
export interface ParsedQuery {
  readonly filter: FilterNode | undefined;
  readonly sort: ReadonlyArray<SortKey>;
  readonly limit: number;
  /** The sort values of the last item of the previous page, then its id and the `thenBy` values. Absent on the first page. */
  readonly after: ReadonlyArray<Scalar> | undefined;
  /** What a cursor of this query is bound to: the same conditions and sort, or the cursor is refused. */
  readonly digest: string;
  /** The fields after the id in the order, from the registry. */
  readonly thenBy: ReadonlyArray<string>;
}

/** The query object and paging a `list` receives, as the port's input has them. */
export interface QueryRequest {
  readonly where?: Readonly<Record<string, unknown>> | undefined;
  readonly sort?: ReadonlyArray<unknown> | undefined;
  readonly include?: ReadonlyArray<string> | undefined;
  readonly limit?: number | undefined;
  readonly cursor?: string | undefined;
}

export const DEFAULT_LIMIT = 50;
const MAX_NODES = 50;
const MAX_IN = 50;
const LOGICAL = ["$and", "$or", "$not"] as const;

const refuse = (message: string, field: string, expected?: ReadonlyArray<string>): QueryInvalid =>
  new QueryInvalid({ message, field, ...(expected === undefined ? {} : { expected }) });

const pointer = (...tokens: ReadonlyArray<string | number>): string =>
  tokens.map((token) => `/${String(token).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");

const isDate = isCalendarDate;

interface Walk {
  readonly registry: QueryRegistry;
  nodes: number;
}

const scalarOf = (
  type: "string" | "date" | "int" | "boolean",
  value: unknown,
  at: string,
): Result.Result<Scalar, QueryInvalid> => {
  switch (type) {
    case "string":
      return typeof value === "string"
        ? Result.succeed(value)
        : Result.fail(refuse(`expected a string at ${at}`, at));
    case "date":
      return typeof value === "string" && isDate(value)
        ? Result.succeed(value)
        : Result.fail(refuse(`expected a date YYYY-MM-DD at ${at}`, at));
    case "int":
      return typeof value === "number" && Number.isSafeInteger(value)
        ? Result.succeed(value)
        : Result.fail(refuse(`expected an integer at ${at}`, at));
    case "boolean":
      return typeof value === "boolean"
        ? Result.succeed(value)
        : Result.fail(refuse(`expected true or false at ${at}`, at));
  }
};

const collect = <A>(
  results: ReadonlyArray<Result.Result<A, QueryInvalid>>,
): Result.Result<ReadonlyArray<A>, QueryInvalid> => {
  const out: Array<A> = [];
  for (const result of results) {
    if (Result.isFailure(result)) return Result.fail(result.failure);
    out.push(result.success);
  }
  return Result.succeed(out);
};

const fieldCondition = (
  walk: Walk,
  field: string,
  value: unknown,
  at: string,
): Result.Result<FilterNode, QueryInvalid> => {
  const spec = walk.registry.where[field];
  if (spec === undefined)
    return Result.fail(
      refuse(`${field} is not a field of this collection`, at, Object.keys(walk.registry.where)),
    );
  walk.nodes += 1;
  if (!isRecord(value)) {
    if (!spec.operators.includes("$eq"))
      return Result.fail(refuse(`$eq is not allowed on ${field}`, at, spec.operators));
    return Result.map(scalarOf(spec.type, value, at), (scalar) => ({
      kind: "compare",
      field,
      operator: "$eq",
      value: scalar,
    }));
  }
  const conditions: Array<Result.Result<FilterNode, QueryInvalid>> = Object.entries(value).map(
    ([operator, operand]) => {
      const where = pointer(...at.split("/").slice(1), operator);
      if (!isOperator(operator) || !spec.operators.includes(operator))
        return Result.fail(refuse(`${operator} is not allowed on ${field}`, where, spec.operators));
      switch (operator) {
        case "$exists":
          return typeof operand === "boolean"
            ? Result.succeed<FilterNode>({ kind: "exists", field, exists: operand })
            : Result.fail(refuse(`$exists takes true or false`, where));
        case "$in":
        case "$nin": {
          if (!Array.isArray(operand) || operand.length === 0 || operand.length > MAX_IN)
            return Result.fail(refuse(`${operator} takes a list of 1 to ${MAX_IN} values`, where));
          const values = collect(
            operand.map((item: unknown, index) => scalarOf(spec.type, item, `${where}/${index}`)),
          );
          return Result.map(values, (all): FilterNode => ({
            kind: "member",
            field,
            operator,
            values: all,
          }));
        }
        case "$eq":
        case "$ne":
        case "$lt":
        case "$lte":
        case "$gt":
        case "$gte":
        case "$contains":
        case "$startsWith":
          return Result.map(scalarOf(spec.type, operand, where), (scalar): FilterNode => ({
            kind: "compare",
            field,
            operator,
            value: scalar,
          }));
      }
    },
  );
  return Result.map(collect(conditions), (nodes): FilterNode =>
    nodes.length === 1 && nodes[0] !== undefined ? nodes[0] : { kind: "and", nodes },
  );
};

const OPERATORS: ReadonlyArray<QueryOperator> = [
  "$eq",
  "$ne",
  "$lt",
  "$lte",
  "$gt",
  "$gte",
  "$in",
  "$nin",
  "$exists",
  "$contains",
  "$startsWith",
];

const isOperator = (key: string): key is QueryOperator =>
  OPERATORS.some((operator) => operator === key);

const filterOf = (
  walk: Walk,
  where: Readonly<Record<string, unknown>>,
  at: string,
): Result.Result<FilterNode, QueryInvalid> => {
  if (walk.nodes > MAX_NODES) return Result.fail(refuse(`more than ${MAX_NODES} conditions`, at));
  const parts = Object.entries(where).map(
    ([key, value]): Result.Result<FilterNode, QueryInvalid> => {
      const here = `${at}${pointer(key)}`;
      if (key === "$and" || key === "$or") {
        if (!Array.isArray(value) || value.length === 0)
          return Result.fail(refuse(`${key} takes a non-empty list of conditions`, here));
        const nodes = collect(
          value.map((item: unknown, index) =>
            isRecord(item)
              ? filterOf(walk, item, `${here}/${index}`)
              : Result.fail(refuse(`${key} holds conditions`, `${here}/${index}`)),
          ),
        );
        return Result.map(nodes, (all): FilterNode => ({
          kind: key === "$and" ? "and" : "or",
          nodes: all,
        }));
      }
      if (key === "$not")
        return isRecord(value)
          ? Result.map(filterOf(walk, value, here), (node): FilterNode => ({ kind: "not", node }))
          : Result.fail(refuse(`$not takes a condition`, here));
      if (key.startsWith("$"))
        return Result.fail(
          refuse(`${key} is not an operator of this API`, here, [
            ...LOGICAL,
            ...Object.keys(walk.registry.where),
          ]),
        );
      return fieldCondition(walk, key, value, here);
    },
  );
  return Result.map(collect(parts), (nodes): FilterNode =>
    nodes.length === 1 && nodes[0] !== undefined ? nodes[0] : { kind: "and", nodes },
  );
};

const sortOf = (
  registry: QueryRegistry,
  sort: ReadonlyArray<unknown>,
): Result.Result<ReadonlyArray<SortKey>, QueryInvalid> =>
  collect(
    sort.map((entry, index): Result.Result<SortKey, QueryInvalid> => {
      const at = pointer("sort", index);
      if (!isRecord(entry) || typeof entry["field"] !== "string")
        return Result.fail(refuse(`a sort key is { field, dir }`, at));
      const field = entry["field"];
      if (!registry.sort.includes(field))
        return Result.fail(refuse(`${field} cannot be sorted on`, `${at}/field`, registry.sort));
      const dir = entry["dir"] ?? "asc";
      if (dir !== "asc" && dir !== "desc")
        return Result.fail(refuse(`dir is asc or desc`, `${at}/dir`, ["asc", "desc"]));
      return Result.succeed({ field, direction: dir });
    }),
  );

const CursorBody = Schema.Struct({
  d: Schema.String,
  v: Schema.Array(Schema.Union([Schema.String, Schema.Finite, Schema.Boolean])),
});
const decodeCursorBody = Schema.decodeUnknownResult(Schema.fromJsonString(CursorBody));

/** The cursor of the page that follows an item: the sort values of that item, then its id, bound to the query. */
export const encodeCursor = (digest: string, last: ReadonlyArray<Scalar>): string =>
  // `formatJson` cannot fail, so a page that was read never fails on the way to its cursor
  Base64Url.encode(Formatter.formatJson({ d: digest, v: last } satisfies typeof CursorBody.Type));

const cursorOf = (
  text: string,
  digest: string,
  length: number,
): Result.Result<ReadonlyArray<Scalar>, QueryInvalid> => {
  const bad = refuse("the cursor is not one this query made", "/cursor");
  const decoded = Result.flatMap(
    Result.mapError(Base64Url.decodeString(text), () => bad),
    (json) => Result.mapError(decodeCursorBody(json), () => bad),
  );
  return Result.flatMap(decoded, (body) =>
    body.d === digest && body.v.length === length ? Result.succeed(body.v) : Result.fail(bad),
  );
};

/**
 * Checks a request against the collection's registry. `include` names relations to expand; the registry lists the ones
 * it allows. The first problem found is the one reported.
 */
export const parseQuery = (
  registry: QueryRegistry,
  request: QueryRequest,
): Result.Result<ParsedQuery, QueryInvalid> => {
  const walk: Walk = { registry, nodes: 0 };
  const filter =
    request.where === undefined || Object.keys(request.where).length === 0
      ? Result.succeed(undefined)
      : filterOf(walk, request.where, "/where");
  const sort = sortOf(registry, request.sort ?? []);
  const include = (request.include ?? []).find((name) => !registry.include.includes(name));
  const limit = request.limit ?? Math.min(DEFAULT_LIMIT, registry.maxLimit);
  return Result.flatMap(filter, (parsedFilter) =>
    Result.flatMap(sort, (parsedSort) => {
      if (include !== undefined)
        return Result.fail(refuse(`${include} cannot be included`, "/include", registry.include));
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > registry.maxLimit)
        return Result.fail(refuse(`limit is 1 to ${registry.maxLimit}`, "/limit"));
      const digest = Hash.string(Formatter.formatJson({ parsedFilter, parsedSort })).toString(36);
      const after =
        request.cursor === undefined
          ? Result.succeed(undefined)
          : cursorOf(
              request.cursor,
              digest,
              parsedSort.length + 1 + (registry.thenBy?.length ?? 0),
            );
      return Result.map(after, (cursor): ParsedQuery => ({
        filter: parsedFilter,
        sort: parsedSort,
        limit,
        after: cursor,
        digest,
        thenBy: registry.thenBy ?? [],
      }));
    }),
  );
};
