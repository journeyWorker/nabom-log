/**
 * Whether a section of a day has a write waiting on this device with no connection to send it (`useUnsentAt`), and the
 * words that say so (`UnsentMark`).
 */
import { useMemo } from "react";
import { m } from "../i18n/index.ts";
import type { OutboxRow } from "./db.ts";
import { usePendingRows } from "./hooks.ts";
import { dayOf, sectionOf, type Section } from "./rejections.ts";

/** Whether a write of `section` waits on the device for `day`: one that names another day is not this day's. */
export const unsentAt = (rows: ReadonlyArray<OutboxRow>, section: Section, day: string): boolean =>
  rows.some((row) => {
    if (row.ignoreMissing === true || sectionOf(row.operation) !== section) return false;
    const named = dayOf(row);
    return named === undefined || named === day;
  });

/** True while a write of the section waits on the device and there is no connection to send it. */
export const useUnsentAt = (
  owner: string | undefined,
  section: Section,
  day: string,
  online: boolean,
): boolean => {
  const rows = usePendingRows(owner);
  return useMemo(() => !online && unsentAt(rows, section, day), [online, rows, section, day]);
};

/**
 * What the head of a section of a day says while its writes cannot go: the press already shows on the screen, and this
 * says it is on this device only. The place is held whether it is said or not (an empty status that takes the room left
 * between the title and what is beside it, and no height of its own), so saying it moves nothing under it. The status
 * is in the page from the first frame, so a reader that listens for it hears it come. The sections that hold a text
 * say the same under the text (`FieldFoot`).
 */
export function UnsentMark({ show }: { readonly show: boolean }) {
  return (
    <p role="status" className="min-w-0 flex-1 truncate text-caption text-muted-foreground">
      {show ? m.record_unsent() : null}
    </p>
  );
}
