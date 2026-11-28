import type { RestGroup } from "~/entities/routine/index.ts";
import { RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort, type LocalDate } from "~/shared/lib/dates.ts";
import { Button } from "~/shared/ui/index.ts";
import { MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";

/** The days of a rest in the user's notation: `11/26 ~ 11/28`, or `11/26부터` for a rest with no last day. */
const periodOf = (group: RestGroup): string =>
  group.to === undefined
    ? m.routine_rest_period_from({ from: formatShort(group.from) })
    : group.from === group.to
      ? formatShort(group.from)
      : m.routine_rest_period_range({ from: formatShort(group.from), to: formatShort(group.to) });

/**
 * The rests that are not over, the ones whose day to look again has come first. One that has begun can be ended (the
 * routines come back from today, or from tomorrow when today has a sticker); one that has not begun is cancelled and
 * goes away. A rest with no last day whose day to look again has come says so in the foreground color and offers
 * 더 쉬기; nothing ends a rest but the person.
 */
export function RestList({
  groups,
  today,
  onEnd,
  onMore,
}: {
  readonly groups: ReadonlyArray<RestGroup>;
  readonly today: LocalDate;
  readonly onEnd: (group: RestGroup) => void;
  readonly onMore: (group: RestGroup) => void;
}) {
  return (
    <ul className="flex flex-col">
      <MotionRows>
        {groups.map((group) => (
          <MotionRow key={group.restId} className="flex flex-col gap-1 border-b border-border py-2">
            <div className="flex min-h-target items-center gap-3">
              <span className="flex min-w-target shrink-0 items-center justify-center -space-x-2">
                {group.routines.map((routine) => (
                  <RoutineDot key={routine.id} color={routine.color} className="size-sticker" />
                ))}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body">
                  {group.routines.map((routine) => routine.name).join(", ")}
                </span>
                <span className="truncate text-caption text-muted-foreground">
                  {periodOf(group)}
                  {" · "}
                  {group.phase === "coming" ? m.routine_rest_coming() : m.routine_rest_going()}
                  {group.asking ? (
                    <span className="text-foreground">
                      {" · "}
                      {(group.reviewOn === today
                        ? m.routine_rest_asking_today
                        : m.routine_rest_asking_past)()}
                    </span>
                  ) : (
                    group.to === undefined &&
                    group.reviewOn !== undefined &&
                    ` · ${m.routine_rest_asking_on({ date: formatShort(group.reviewOn) })}`
                  )}
                </span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2 pl-1">
              <Button variant="outline" size="touch" onClick={() => onEnd(group)}>
                {(group.phase === "coming" ? m.routine_rest_cancel : m.routine_rest_end)()}
              </Button>
              {group.asking && (
                <Button variant="outline" size="touch" onClick={() => onMore(group)}>
                  {m.routine_rest_more()}
                </Button>
              )}
            </div>
          </MotionRow>
        ))}
      </MotionRows>
    </ul>
  );
}
