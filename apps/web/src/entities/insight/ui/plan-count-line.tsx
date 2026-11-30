import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";

/** The counts of a month the line is made of: the plans of its days that have come, and what was done. */
export interface PlanCounts {
  readonly planned: number;
  readonly done: number;
  readonly recovered: number;
  readonly bonus: number;
  /** To-dos with no day ticked in the month (D69): in no plan of a day, so said apart. */
  readonly todos: number;
}

/** Whether there is a line to say: the month has a plan, a plan taken up again, a bonus sticker or a to-do ticked. */
export const hasPlanCounts = (counts: PlanCounts): boolean =>
  counts.planned > 0 || counts.recovered > 0 || counts.bonus > 0 || counts.todos > 0;

/** A message with its numbers in the ink at 20px bold and the words around them quiet. */
function Counted({ message }: { readonly message: string }) {
  return (
    <span>
      {message.split(/(\d+)/).map((part, index) =>
        /^\d+$/.test(part) ? (
          <span key={index} className="text-title font-bold text-foreground">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </span>
  );
}

/**
 * "계획한 일 12개 중 10개 해냄 · 다시 챙긴 일 2 · 보너스 스티커 3 · 해낸 할 일 4": only counts, and a part that is 0 is left out.
 * Under the calendar, on the page of the month and on the growth tab it is this one line.
 */
export function PlanCountLine({
  counts,
  large = false,
  className,
}: {
  readonly counts: PlanCounts;
  /** The line at 20px, for the page of a month where it is the one thing said; under the calendar it is a 14px line. */
  readonly large?: boolean;
  readonly className?: string;
}) {
  const parts = [
    ...(counts.planned > 0
      ? [m.growth_line_planned({ total: counts.planned, done: counts.done })]
      : []),
    ...(counts.recovered > 0 ? [m.growth_line_recovered({ count: counts.recovered })] : []),
    ...(counts.bonus > 0 ? [m.growth_line_bonus({ count: counts.bonus })] : []),
    ...(counts.todos > 0 ? [m.growth_line_todos({ count: counts.todos })] : []),
  ];
  if (parts.length === 0) return null;
  return (
    <p
      className={cx(
        "tabular flex flex-wrap items-baseline gap-x-2 text-muted-foreground",
        large ? "text-title" : "text-label",
        className,
      )}
    >
      {parts.map((message, index) => (
        <span key={message} className="flex items-baseline gap-x-2">
          <Counted message={message} />
          {index < parts.length - 1 && <span aria-hidden>·</span>}
        </span>
      ))}
    </p>
  );
}
