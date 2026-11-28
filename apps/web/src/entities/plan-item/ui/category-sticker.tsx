import type { Category } from "~/shared/api/index.ts";
import { StickerDisc } from "~/shared/ui/art/index.ts";

/** A plan's sticker in its category colour. */
export function CategorySticker({
  category,
  size = 28,
}: {
  readonly category: Category;
  readonly size?: number;
}) {
  return <StickerDisc category={category} size={size} />;
}
