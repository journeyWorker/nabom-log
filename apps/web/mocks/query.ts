/**
 * A `list` of the mock server: the contract's parsed query (`parseQuery`: the registry's fields, operators, `limit`,
 * the cursor) evaluated on rows in memory, as the store's SQL does. A condition on a missing value is neither true nor
 * false (SQL's NULL), so `not` of it holds nothing either.
 */
import { encodeCursor, type FilterNode, type ParsedQuery, type Scalar } from "@nabom/contract";

/** The columns of a row a query may name; a missing value is `undefined` (NULL). */
export type Fields = Readonly<Record<string, Scalar | undefined>>;

type Truth = boolean | null;

const order = (a: Scalar, b: Scalar): number => (a < b ? -1 : a > b ? 1 : 0);

const holds = (fields: Fields, node: FilterNode): Truth => {
  switch (node.kind) {
    case "compare": {
      const value = fields[node.field];
      if (value === undefined) return null;
      const { operator, value: against } = node;
      switch (operator) {
        case "$eq":
          return value === against;
        case "$ne":
          return value !== against;
        case "$lt":
          return order(value, against) < 0;
        case "$lte":
          return order(value, against) <= 0;
        case "$gt":
          return order(value, against) > 0;
        case "$gte":
          return order(value, against) >= 0;
        case "$contains":
          return String(value).toLowerCase().includes(String(against).toLowerCase());
        case "$startsWith":
          return String(value).toLowerCase().startsWith(String(against).toLowerCase());
        default:
          operator satisfies never;
          return null;
      }
    }
    case "member": {
      const value = fields[node.field];
      if (value === undefined) return null;
      return node.values.includes(value) === (node.operator === "$in");
    }
    case "exists":
      return (fields[node.field] !== undefined) === node.exists;
    case "and": {
      const parts = node.nodes.map((inner) => holds(fields, inner));
      return parts.includes(false) ? false : parts.includes(null) ? null : true;
    }
    case "or": {
      const parts = node.nodes.map((inner) => holds(fields, inner));
      return parts.includes(true) ? true : parts.includes(null) ? null : false;
    }
    case "not": {
      const inner = holds(fields, node.node);
      return inner === null ? null : !inner;
    }
  }
};

/** Rows after a position: the keyset condition of the store, `>` for an ascending key and `<` for a descending one. */
const isAfter = (
  fields: Fields,
  keys: ParsedQuery["sort"],
  after: ReadonlyArray<Scalar>,
): boolean =>
  keys.some((key, at) => {
    const value = fields[key.field];
    const mark = after[at];
    if (value === undefined || mark === undefined) return false;
    const same = keys.slice(0, at).every((earlier, from) => fields[earlier.field] === after[from]);
    return same && (key.direction === "asc" ? order(value, mark) > 0 : order(value, mark) < 0);
  });

const byKeys =
  (keys: ParsedQuery["sort"]) =>
  (a: Fields, b: Fields): number => {
    for (const key of keys) {
      const left = a[key.field];
      const right = b[key.field];
      const sign =
        left === right ? 0 : left === undefined ? -1 : right === undefined ? 1 : order(left, right);
      if (sign !== 0) return key.direction === "asc" ? sign : -sign;
    }
    return 0;
  };

/** The page a query asks for: the sort it named and then the id, `limit` rows, and the cursor of the page after. */
export const listOf = <Row>(
  rows: ReadonlyArray<Row>,
  fieldsOf: (row: Row) => Fields,
  query: ParsedQuery,
): { readonly items: ReadonlyArray<Row>; readonly nextCursor?: string } => {
  const keys: ParsedQuery["sort"] = [...query.sort, { field: "id", direction: "asc" }];
  const matched = rows
    .map((row) => ({ row, fields: fieldsOf(row) }))
    .filter(
      ({ fields }) =>
        (query.filter === undefined || holds(fields, query.filter) === true) &&
        (query.after === undefined || isAfter(fields, keys, query.after)),
    )
    .sort((a, b) => byKeys(keys)(a.fields, b.fields));
  const page = matched.slice(0, query.limit);
  const last = page.at(-1);
  if (matched.length <= query.limit || last === undefined) return { items: page.map((m) => m.row) };
  return {
    items: page.map((m) => m.row),
    nextCursor: encodeCursor(
      query.digest,
      keys.map((key) => last.fields[key.field] ?? ""),
    ),
  };
};
