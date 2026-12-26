import { StoreFailed } from "@nabom/kernel";
import { Cause } from "effect";

/**
 * The messages of an error and of the causes under it: `SqlError` keeps the driver's message in its reason's cause, and
 * drizzle hands a failed query's `SqlError` on inside an Effect `Cause`, which is no error and has no message.
 */
export const causeMessage = (error: unknown, depth = 0): string => {
  if (Cause.isCause(error)) return causeMessage(Cause.squash(error), depth);
  if (depth > 4 || typeof error !== "object" || error === null) return String(error);
  const own = error instanceof Error ? error.message : "";
  const cause: unknown = Reflect.get(error, "cause");
  if (cause === undefined || cause === error) return own;
  const below = causeMessage(cause, depth + 1);
  return own === "" || own === below ? below : `${own}: ${below}`;
};

export const storeFailed = (action: string, error: unknown): StoreFailed =>
  new StoreFailed({ message: `${action}: ${causeMessage(error)}` });
