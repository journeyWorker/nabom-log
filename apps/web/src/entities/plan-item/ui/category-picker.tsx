import { useId } from "react";
import { CATEGORIES, type Category } from "~/shared/api/index.ts";
import { categoryName } from "../model/category-name.ts";
import { m } from "~/shared/i18n/index.ts";
import { StickerDisc } from "~/shared/ui/art/index.ts";
import { Field, FieldLabel, ToggleGroup, ToggleGroupItem } from "~/shared/ui/index.ts";

/** The five categories as round stickers with their names under them; the chosen one has a ring. */
export function CategoryPicker({
  value,
  onChange,
}: {
  readonly value: Category;
  readonly onChange: (value: Category) => void;
}) {
  const label = useId();
  return (
    <Field className="gap-2">
      <FieldLabel id={label}>{m.day_category_label()}</FieldLabel>
      <ToggleGroup
        aria-labelledby={label}
        type="single"
        value={value}
        onValueChange={(chosen) => {
          const next = CATEGORIES.find((category) => category === chosen);
          if (next !== undefined) onChange(next);
        }}
        className="grid w-full grid-cols-5 gap-0"
      >
        {CATEGORIES.map((category) => (
          <ToggleGroupItem
            key={category}
            value={category}
            className="h-auto w-full min-w-0 flex-col gap-1 px-0 hover:bg-transparent data-[state=on]:bg-transparent"
          >
            <span className="flex size-target items-center justify-center rounded-full group-hover/toggle:bg-accent group-data-[state=on]/toggle:selected-mark">
              <StickerDisc category={category} className="size-sticker" />
            </span>
            <span className="text-caption text-muted-foreground group-data-[state=on]/toggle:font-bold group-data-[state=on]/toggle:text-foreground">
              {categoryName(category)}
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}
