import { StickerDisc, type StickerCategory } from "~/shared/ui/art/index.ts";

/**
 * The colour of the sticker a done plan gets, wherever it is stuck (the row, the month's cell, the block, the evening
 * review, the album): the green one. The plan's kind has its own colour in the pickers and the blocks' faces, never on the
 * sticker, so 함 is one colour on every screen (visual-v4).
 */
export const DONE_STICKER: StickerCategory = "todo";

/** The sticker of a plan that is done. */
export function DoneSticker({ size = 28 }: { readonly size?: number }) {
  return <StickerDisc category={DONE_STICKER} size={size} />;
}
