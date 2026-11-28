import type { ReactNode } from "react";
import { CategoryPicker, MemoField } from "~/entities/plan-item/index.ts";
import type { Category } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { TextField } from "~/shared/ui/index.ts";

/** What a plan waiting in 언젠가 is: a title, a category and a note. It has no date. */
export function SomedayFields({
  title,
  category,
  memo,
  error,
  onTitle,
  onCategory,
  note,
  onMemo,
}: {
  readonly title: string;
  readonly category: Category;
  readonly memo: string;
  readonly error: string | undefined;
  readonly onTitle: (title: string) => void;
  readonly onCategory: (category: Category) => void;
  readonly note?: ReactNode;
  readonly onMemo: (memo: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={m.someday_title_label()}
        value={title}
        onValueChange={onTitle}
        error={error}
        note={note}
      />
      <CategoryPicker value={category} onChange={onCategory} />
      <MemoField value={memo} onChange={onMemo} />
    </div>
  );
}
