import { Progress } from "~/shared/ui/index.ts";

/**
 * How far something is, as a bar with its words above it (`3/8` is the words' job: there is no percent on a screen).
 * A total of nothing is a full bar.
 */
export function ProgressLine({
  label,
  detail,
  done,
  total,
}: {
  readonly label: string;
  readonly detail?: string;
  readonly done: number;
  readonly total: number;
}) {
  return (
    <Progress
      aria-label={label}
      value={total === 0 ? 1 : done}
      max={Math.max(total, 1)}
      className="flex-col flex-nowrap gap-2 [&_[data-slot=progress-track]]:h-2"
    >
      <span className="flex items-baseline justify-between gap-3 text-label text-muted-foreground">
        <span>{label}</span>
        {detail !== undefined && <span className="tabular">{detail}</span>}
      </span>
    </Progress>
  );
}
