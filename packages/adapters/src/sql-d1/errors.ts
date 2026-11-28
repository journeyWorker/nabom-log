import { StoreFailed } from "@nabom/kernel";

/** The messages of an error and of the causes under it (`SqlError` keeps the driver's message in its reason's cause). */
export const causeMessage = (error: unknown, depth = 0): string => {
  if (depth > 4 || typeof error !== "object" || error === null) return String(error);
  const own = error instanceof Error ? error.message : "";
  const cause: unknown = Reflect.get(error, "cause");
  if (cause === undefined || cause === error) return own;
  const below = causeMessage(cause, depth + 1);
  return own === "" || own === below ? below : `${own}: ${below}`;
};

export const storeFailed = (action: string, error: unknown): StoreFailed =>
  new StoreFailed({ message: `${action}: ${causeMessage(error)}` });
