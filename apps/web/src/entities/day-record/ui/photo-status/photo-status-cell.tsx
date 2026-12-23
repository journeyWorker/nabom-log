import type { ReactNode } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";

export interface PhotoStatusCellProps {
  readonly date: LocalDate;
  /**
   * Where it stands: `row` the day's photo row, `title` beside 돌아보기's `사진 & 일기`, `card` on an album card, `top`
   * the head line of the album and of `이 달의 한 장`.
   */
  readonly place: "row" | "title" | "card" | "top";
  /** It keeps its place and says nothing: another cell speaks of this day. */
  readonly quiet?: boolean | undefined;
  /** It was pressed: the sheet is to open on `id`, the first failure the cell speaks of. */
  readonly onOpenSheet: (id: string) => void;
  /** `다시 해보기` was pressed, `id` the first of the photos tried again: the screen moves the focus. */
  readonly onRetry: (id: string) => void;
}

/** The one thing a day's photos say (`useDayPhotoStatus().summary`), in a place it keeps with nothing to say. */
export const PhotoStatusCell: (props: PhotoStatusCellProps) => ReactNode = () => null;
