/**
 * The names of the plans and routines the device has read, kept while the app is open (and re-read from the saved reads
 * at its start): a record the server refused is told with the name of what it was about, and the thing may be gone by then
 * (a plan deleted on another device is not in the read any more). Only the ids a write names are asked, and an id is
 * the same on every account's device, so nothing of one person's reaches another's list.
 */
const known = new Map<string, string>();
/** How many names are kept: the newest. */
const LIMIT = 2000;

/** The reads that carry names, and the members that say which one is the id and which the name. */
const NAME_OF_READ: Readonly<Record<string, { readonly id: string; readonly name: string }>> = {
  "plan-items.list": { id: "id", name: "title" },
  "plan-series.expand": { id: "seriesId", name: "title" },
  "routines.list": { id: "id", name: "name" },
};

const stringAt = (item: unknown, key: string): string | undefined => {
  if (typeof item !== "object" || item === null) return undefined;
  const value: unknown = Object.entries(item).find(([name]) => name === key)?.[1];
  return typeof value === "string" ? value : undefined;
};

/** Keeps the names of the items of one read (`operation` is the read's name; any other read has none). */
export const rememberReadNames = (operation: unknown, data: unknown): void => {
  if (typeof operation !== "string" || !Object.hasOwn(NAME_OF_READ, operation)) return;
  const fields = NAME_OF_READ[operation];
  const items: unknown =
    typeof data === "object" && data !== null && "items" in data ? data.items : undefined;
  if (fields === undefined || !Array.isArray(items)) return;
  for (const item of items) {
    const id = stringAt(item, fields.id);
    const name = stringAt(item, fields.name);
    if (id === undefined || name === undefined) continue;
    known.delete(id);
    known.set(id, name);
  }
  while (known.size > LIMIT) {
    const oldest = known.keys().next();
    if (oldest.done === true) break;
    known.delete(oldest.value);
  }
};

/** The name that was read for the id, even when it is not in any read now. */
export const rememberedName = (id: string): string | undefined => known.get(id);
