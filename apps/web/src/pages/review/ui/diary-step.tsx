import { PhotoDiary } from "~/entities/day-record/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/**
 * The photos and the diary: a writing surface (the diary's text is 17px) with the photos over it. The photos are picked,
 * made smaller on the device and put on the day by the rules of the day's photos; the diary is up to 10,000 characters
 * and its count shows only past nine tenths of that. What is written is kept as it is written, so closing at any
 * point leaves it.
 */
export function DiaryStep({
  date,
  online,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col pb-6">
      <PhotoDiary date={date} online={online} />
    </div>
  );
}
