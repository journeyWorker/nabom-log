/** Joins class names, skipping what is falsy. */
export const cx = (...parts: ReadonlyArray<string | false | null | undefined>): string =>
  parts.filter((part): part is string => typeof part === "string" && part !== "").join(" ");
