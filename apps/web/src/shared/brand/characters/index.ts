/* Cut-out stickers, 256px tall (@2x), white die-cut edge, transparent background. */
import ttottungiAcorn from "./ttottungi-acorn.webp";
import ttottungiJump from "./ttottungi-jump.webp";
import ttottungiSit from "./ttottungi-sit.webp";
import ttottungiSleep from "./ttottungi-sleep.webp";
import ttottungiSticker from "./ttottungi-sticker.webp";
import ttottungiWave from "./ttottungi-wave.webp";
import ttongguriAcorn from "./ttongguri-acorn.webp";
import ttongguriJump from "./ttongguri-jump.webp";
import ttongguriSit from "./ttongguri-sit.webp";
import ttongguriSleep from "./ttongguri-sleep.webp";
import ttongguriSticker from "./ttongguri-sticker.webp";
import ttongguriWave from "./ttongguri-wave.webp";
import emotion1 from "./emotion-1.webp";
import emotion2 from "./emotion-2.webp";
import emotion3 from "./emotion-3.webp";
import emotion4 from "./emotion-4.webp";
import emotion5 from "./emotion-5.webp";
import emotion6 from "./emotion-6.webp";
import emotion7 from "./emotion-7.webp";
import emotion8 from "./emotion-8.webp";
import acorn1 from "./acorn-1.webp";
import acorn2 from "./acorn-2.webp";
import acorn3 from "./acorn-3.webp";
import acorn4 from "./acorn-4.webp";
import acorn5 from "./acorn-5.webp";
import bonusEarly from "./bonus-early.webp";
import bonusMore from "./bonus-more.webp";
import bonusTtongguri from "./bonus-ttongguri.webp";
import cell1 from "./emotion-cell-1.webp";
import cell2 from "./emotion-cell-2.webp";
import cell3 from "./emotion-cell-3.webp";
import cell4 from "./emotion-cell-4.webp";
import cell5 from "./emotion-cell-5.webp";
import cell6 from "./emotion-cell-6.webp";
import cell7 from "./emotion-cell-7.webp";
import cell8 from "./emotion-cell-8.webp";

export const characters = {
  ttottungi: {
    sit: ttottungiSit,
    wave: ttottungiWave,
    acorn: ttottungiAcorn,
    sticker: ttottungiSticker,
    sleep: ttottungiSleep,
    jump: ttottungiJump,
  },
  ttongguri: {
    sit: ttongguriSit,
    wave: ttongguriWave,
    acorn: ttongguriAcorn,
    sticker: ttongguriSticker,
    sleep: ttongguriSleep,
    jump: ttongguriJump,
  },
  /** Bonus stickers with the lettering removed; the UI writes the words beside them. */
  bonus: { early: bonusEarly, more: bonusMore, ttongguri: bonusTtongguri },
  /** Five acorn stickers: plain, face, two acorns, sprout, golden. */
  acorns: [acorn1, acorn2, acorn3, acorn4, acorn5],
} as const;

/**
 * Ttottungi's eight faces on a pastel circle (256x256, transparent corners).
 * Index follows the sheet, top to bottom, left to right; the mapping from index to
 * feeling lives with the feature that uses it.
 */
export const emotionFaces = [
  emotion1,
  emotion2,
  emotion3,
  emotion4,
  emotion5,
  emotion6,
  emotion7,
  emotion8,
] as const;

/**
 * The same eight faces for a small circle (96x96, the head only on the same pastel, no hearts, flames or cups that
 * leave the circle): a calendar cell is 20px, a row of a list 28px. Same order as `emotionFaces`.
 */
export const emotionCellFaces = [cell1, cell2, cell3, cell4, cell5, cell6, cell7, cell8] as const;
