import { useState } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** Whether `date` has been read since it was opened: once it was it stays so, and a retry does not take it away. */
const useOnceRead = (date: LocalDate, read: boolean): boolean => {
  const [day, setDay] = useState(read ? date : undefined);
  if (read && day !== date) setDay(date);
  return day === date;
};

/**
 * When a day is drawn: once its own plans, its order and the routines are read (or cannot be). Until then its place under
 * the date line is empty, as the app's first frame has it (`DayPending`), and the reads land where nothing is seen yet, so
 * nothing seen is moved by them (D40). Another day opened in the same page is drawn the same way: not from the day
 * before's rows, nor in the written order before its own order comes. The memo is the last of the list, which does not wait
 * for it: its line is held (`DayMemo`). In the timetable it stands over the hours, so they are drawn once it is read too.
 */
export const useDayDrawn = ({
  date,
  rowsRead,
  recordRead,
  hours,
}: {
  readonly date: LocalDate;
  /** The plans, their order and the routines are read, or cannot be. */
  readonly rowsRead: boolean;
  /** What the day holds besides its plans is read, or cannot be. */
  readonly recordRead: boolean;
  /** The day is shown as its hours. */
  readonly hours: boolean;
}): { readonly drawn: boolean; readonly recordKnown: boolean } => {
  const rowsKnown = useOnceRead(date, rowsRead);
  const recordKnown = useOnceRead(date, recordRead);
  return { drawn: rowsKnown && (!hours || recordKnown), recordKnown };
};
