import type { FilterNode, ParsedQuery, Scalar, SortKey } from "@nabom/contract";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  not,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { Schema } from "effect";

/** The columns a query may name: the registry's fields of a collection, and the id every order ends with. */
export type Columns = Readonly<Record<string, AnySQLiteColumn | SQL>>;

/** A field the registry allowed but this table has no column for is a bug of the registry or of this map. */
export class UnknownColumn extends Schema.TaggedError<UnknownColumn>()("UnknownColumn", {
  message: Schema.String,
}) {}

const columnOf = (columns: Columns, field: string): SQL => {
  const column = columns[field];
  if (column === undefined)
    throw new UnknownColumn({ message: `the table has no column for ${field}` });
  return sql`${column}`;
};

// SQLite binds a number or a string; a boolean is its 0 or 1.
const bound = (value: Scalar): string | number =>
  typeof value === "boolean" ? Number(value) : value;

/** `%` and `_` of the user's text are text, not wildcards: each is escaped with `\`, which `ESCAPE` names. */
const escapeLike = (text: string): string =>
  text.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");

const like = (column: SQL, pattern: string): SQL => sql`${column} LIKE ${pattern} ESCAPE '\\'`;

type CompareOperator = Extract<FilterNode, { readonly kind: "compare" }>["operator"];

/** The SQL of each comparison of a column with one value. */
const COMPARISONS = {
  $eq: (column, value) => eq(column, value),
  $ne: (column, value) => ne(column, value),
  $lt: (column, value) => lt(column, value),
  $lte: (column, value) => lte(column, value),
  $gt: (column, value) => gt(column, value),
  $gte: (column, value) => gte(column, value),
  $contains: (column, value) => like(column, `%${escapeLike(String(value))}%`),
  $startsWith: (column, value) => like(column, `${escapeLike(String(value))}%`),
} satisfies Record<CompareOperator, (column: SQL, value: string | number) => SQL>;

/** One condition of the filter, every value a bound parameter. `undefined` is "no condition" (an empty `and`). */
const conditionOf = (columns: Columns, node: FilterNode): SQL | undefined => {
  switch (node.kind) {
    case "compare":
      return COMPARISONS[node.operator](columnOf(columns, node.field), bound(node.value));
    case "member": {
      const column = columnOf(columns, node.field);
      const values = node.values.map(bound);
      return node.operator === "$in" ? inArray(column, values) : notInArray(column, values);
    }
    case "exists": {
      const column = columnOf(columns, node.field);
      return node.exists ? isNotNull(column) : isNull(column);
    }
    case "and":
      return and(...node.nodes.map((inner) => conditionOf(columns, inner)));
    case "or":
      return or(...node.nodes.map((inner) => conditionOf(columns, inner)));
    case "not": {
      const inner = conditionOf(columns, node.node);
      return inner === undefined ? undefined : not(inner);
    }
    default:
      node satisfies never;
      return undefined;
  }
};

/** The sort the query asked for and then the id, ascending: the order is total, so a keyset position is exact. */
export const orderKeys = (query: ParsedQuery): ReadonlyArray<SortKey> => [
  ...query.sort,
  { field: "id", direction: "asc" },
  ...query.thenBy.map((field): SortKey => ({ field, direction: "asc" })),
];

export const orderBy = (columns: Columns, query: ParsedQuery): ReadonlyArray<SQL> =>
  orderKeys(query).map((key) =>
    key.direction === "asc"
      ? asc(columnOf(columns, key.field))
      : desc(columnOf(columns, key.field)),
  );

/**
 * The rows after a position: `after` is the sort values of the last item of the previous page and then its id. In
 * lexicographic order that is `k1 > a1`, or `k1 = a1 AND k2 > a2`, and so on, `>` for an ascending key and `<` for a
 * descending one.
 */
const afterCondition = (
  columns: Columns,
  query: ParsedQuery,
  after: ReadonlyArray<Scalar>,
): SQL | undefined => {
  const keys = orderKeys(query);
  if (after.length !== keys.length)
    throw new UnknownColumn({
      message: `the cursor holds ${after.length} values for ${keys.length} sort keys`,
    });
  const branches = keys.map((key, index) => {
    const equal = keys
      .slice(0, index)
      .map((earlier, at) => eq(columnOf(columns, earlier.field), bound(after[at] ?? "")));
    const column = columnOf(columns, key.field);
    const value = bound(after[index] ?? "");
    return and(...equal, key.direction === "asc" ? gt(column, value) : lt(column, value));
  });
  return or(...branches);
};

/**
 * The `WHERE` of a query: its filter and, on a later page, the keyset condition. `keys` are the columns the order and the
 * cursor are made of, when they differ from the ones a filter reads: a column that may be null is ordered as `''`.
 */
export const whereOf = (
  columns: Columns,
  query: ParsedQuery,
  keys: Columns = columns,
): SQL | undefined => {
  const filter = query.filter === undefined ? undefined : conditionOf(columns, query.filter);
  const after = query.after === undefined ? undefined : afterCondition(keys, query, query.after);
  return and(filter, after);
};
