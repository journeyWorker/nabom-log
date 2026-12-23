import { useWindowClass } from "~/shared/lib/window/index.ts";

/**
 * What of the day scrolls (the same elements in all three, `DayBoxes`):
 *
 * - `phone`, under 600px: everything under the head, from the week's days on;
 * - `wide`, from 840px with a column beside it: from the date line on, the week's days standing over it;
 * - `asIs`, 600 to 839px, a low wide window, and the day beside the calendar: the list or the hours alone.
 */
export type DayArrangement = "phone" | "wide" | "asIs";

export function useDayArrangement(embedded = false): DayArrangement {
  const { size, columns } = useWindowClass();
  if (embedded) return "asIs";
  if (size === "compact") return "phone";
  return size === "expanded" && columns >= 2 ? "wide" : "asIs";
}
