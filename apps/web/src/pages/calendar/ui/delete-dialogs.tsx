import type { Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { ConfirmDialog } from "~/shared/ui/index.ts";

export type DeleteScope = "item" | "thisOnly" | "series";

/** Nothing is deleted without asking: a plan asks once, a rule's occurrence asks which of the two. */
export function DeleteDialogs({
  entry,
  open,
  onOpenChange,
  onDelete,
  childCount = 0,
}: {
  readonly entry: Entry;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onDelete: (scope: DeleteScope) => void | Promise<void>;
  /** How many to-dos hang on the plan: they are not deleted with it, and the dialog says where they go. */
  readonly childCount?: number;
}) {
  return entry.recurring ? (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={m.repeat_delete_title({ title: entry.title })}
      cancelLabel={m.common_cancel()}
      actions={[
        {
          label: m.repeat_this_only(),
          detail: m.repeat_this_only_detail(),
          onClick: () => void onDelete("thisOnly"),
        },
        {
          label: m.repeat_all(),
          detail: m.repeat_all_detail(),
          onClick: () => void onDelete("series"),
        },
      ]}
    />
  ) : (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={m.day_delete_title({ title: entry.title })}
      detail={
        childCount > 0
          ? `${m.day_delete_detail()} ${m.plan_delete_children({ count: childCount })}`
          : m.day_delete_detail()
      }
      cancelLabel={m.common_cancel()}
      actions={[{ label: m.common_delete(), onClick: () => void onDelete("item") }]}
    />
  );
}
