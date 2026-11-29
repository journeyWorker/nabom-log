import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";

/** "4개 중 3개 해냄 · 미룸 1 · 보너스 스티커 1": the parts that are 0 are left out, and with no plan "N개 중 M개 해냄" is too. */
export function DaySummaryLine({ summary }: { readonly summary: DaySummary }) {
  const parts = [
    ...(summary.total > 0
      ? [m.day_summary_done({ total: summary.total, done: summary.done })]
      : []),
    ...(summary.postponed > 0 ? [m.day_summary_postponed({ count: summary.postponed })] : []),
    ...(summary.bonus > 0 ? [m.day_summary_bonus({ count: summary.bonus })] : []),
  ];
  return <p className="tabular truncate text-label text-muted-foreground">{parts.join(" · ")}</p>;
}
