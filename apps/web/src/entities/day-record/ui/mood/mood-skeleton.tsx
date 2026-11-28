import { m } from "~/shared/i18n/index.ts";
import { Skeleton } from "~/shared/ui/index.ts";

/**
 * The place of the faces while the day is read, the height they will have: the one row of a chosen face when the
 * calendar already knows the day has one, else the faces of the choice, five to a row, and the line under them. The
 * page does not move when the answer comes.
 */
export function MoodSkeleton({
  chosen,
  count,
}: {
  readonly chosen: boolean;
  readonly count: number;
}) {
  return (
    <div aria-label={m.common_loading()} className="flex flex-col gap-3">
      {chosen ? (
        <div className="flex h-row items-center gap-3 pl-1">
          <Skeleton className="size-target rounded-full" />
          <Skeleton className="h-5 w-24" />
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-x-2 gap-y-2 p-1">
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className="flex min-h-target flex-col items-center gap-1 py-1">
              <Skeleton className="size-13 rounded-full" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      )}
      {/* the line field: its label, its 44px box and the line under it (`field-foot.tsx`) */}
      <Skeleton className="h-20.5 w-full rounded-surface" />
    </div>
  );
}
