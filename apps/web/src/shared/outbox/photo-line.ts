/**
 * What the rows of the outbox say of photos. A photo's attach and detach are its rows, with files on the device or none;
 * every rule that asks "is this a photo's" or "which photo's" asks here.
 */
import { Predicate } from "effect";
import type { OutboxRow } from "./db.ts";

type Named = Pick<OutboxRow, "operation" | "input">;

const idIn = (input: unknown): string | undefined =>
  typeof input === "object" && input !== null && "id" in input && typeof input.id === "string"
    ? input.id
    : undefined;

/** The photo an attach row names; any other row names none. */
export const photoIdOf = (row: Named): string | undefined =>
  row.operation === "photos.attach" ? idIn(row.input) : undefined;

/** The photo a row of the line is about, put on its day or taken off it: what goes for one waits for what went before. */
export const lineIdOf = (row: Named): string | undefined =>
  row.operation === "photos.attach" || row.operation === "photos.detach"
    ? idIn(row.input)
    : undefined;

/** Where an attach puts its photo. One of a build that gave no order stands by when it was put on the device. */
export const placeOfAttach = (
  row: Named & Pick<OutboxRow, "createdAt">,
): { readonly id: string; readonly day: string; readonly order: number } | undefined => {
  const { input } = row;
  const id = photoIdOf(row);
  const day = Predicate.hasProperty(input, "day") ? input.day : undefined;
  const order = Predicate.hasProperty(input, "order") ? input.order : undefined;
  return id === undefined || typeof day !== "string"
    ? undefined
    : { id, day, order: typeof order === "number" ? order : row.createdAt };
};

/**
 * The line (`rows`, oldest first) with every attach that a later detach of the same photo undoes put together with it, as
 * taking a photo off does now: the attach is gone, and the detach is there, for the server alone, only when the attach may
 * have reached it. A build before this one left the two behind each other. The same array when there is nothing to do.
 */
export const mergeDetached = (rows: ReadonlyArray<OutboxRow>): ReadonlyArray<OutboxRow> => {
  if (!rows.some((row) => row.operation === "photos.detach")) return rows;
  let line: ReadonlyArray<OutboxRow> = rows;
  for (const row of rows) {
    if (row.operation !== "photos.detach") continue;
    const id = lineIdOf(row);
    const at = line.indexOf(row);
    const undone = line.slice(0, at).filter((each) => photoIdOf(each) === id);
    if (id === undefined || undone.length === 0) continue;
    const reached = undone.some((each) => each.unsent !== true);
    line = line.flatMap((each) => {
      if (undone.includes(each)) return [];
      if (each !== row) return [each];
      return reached ? [{ ...row, ignoreMissing: true as const }] : [];
    });
  }
  return line;
};
