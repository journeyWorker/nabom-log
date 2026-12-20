import { DayPhotoAdd } from "~/entities/day-record/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useKeyboardUp } from "~/shared/lib/window/index.ts";

/** Give the week strip and the writing line their room while the keyboard is up, without ending a photo pick. */
export function DayPhotoRow({
  date,
  noticeHost,
}: {
  readonly date: LocalDate;
  readonly noticeHost: HTMLDivElement | null;
}) {
  const typing = useKeyboardUp();
  return (
    <div
      data-arrive
      inert={typing}
      className={cx(
        "grid shrink-0 transition-[grid-template-rows,opacity] duration-base ease-enter motion-reduce:transition-none",
        typing ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
      )}
    >
      <div className={cx("min-h-0", typing && "overflow-clip")}>
        <DayPhotoAdd date={date} className="mx-margin mb-2 w-28" noticeHost={noticeHost} />
      </div>
    </div>
  );
}
