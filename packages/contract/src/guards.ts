/**
 * The package's one type guard for a JSON object. A query's `where` is a grammar over arbitrary JSON that a Schema
 * cannot describe; the parser narrows it here and checks every field it reads with `typeof` and `Array.isArray`.
 */
export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
