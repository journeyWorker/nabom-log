/* Cut-out stickers, 256px tall (@2x), white die-cut edge, transparent background. */
import squirrelAcorn from "./squirrel-acorn.webp";
import squirrelJump from "./squirrel-jump.webp";
import squirrelSit from "./squirrel-sit.webp";
import squirrelSleep from "./squirrel-sleep.webp";
import squirrelSticker from "./squirrel-sticker.webp";
import squirrelWave from "./squirrel-wave.webp";
import redPandaAcorn from "./red-panda-acorn.webp";
import redPandaJump from "./red-panda-jump.webp";
import redPandaSit from "./red-panda-sit.webp";
import redPandaSleep from "./red-panda-sleep.webp";
import redPandaSticker from "./red-panda-sticker.webp";
import redPandaWave from "./red-panda-wave.webp";
import emotion1 from "./emotion-1.webp";
import emotion2 from "./emotion-2.webp";
import emotion3 from "./emotion-3.webp";
import emotion4 from "./emotion-4.webp";
import emotion5 from "./emotion-5.webp";
import emotion6 from "./emotion-6.webp";
import emotion7 from "./emotion-7.webp";
import emotion8 from "./emotion-8.webp";
import emotion9 from "./emotion-9.webp";
import emotion10 from "./emotion-10.webp";
import emotion11 from "./emotion-11.webp";
import emotion12 from "./emotion-12.webp";
import emotion13 from "./emotion-13.webp";
import emotion14 from "./emotion-14.webp";
import emotion15 from "./emotion-15.webp";
import emotion16 from "./emotion-16.webp";
import emotion17 from "./emotion-17.webp";
import emotion18 from "./emotion-18.webp";
import acorn1 from "./acorn-1.webp";
import acorn2 from "./acorn-2.webp";
import acorn3 from "./acorn-3.webp";
import acorn4 from "./acorn-4.webp";
import acorn5 from "./acorn-5.webp";
import bonusEarly from "./bonus-early.webp";
import bonusMore from "./bonus-more.webp";
import bonusRedPanda from "./bonus-red-panda.webp";
import cell1 from "./emotion-cell-1.webp";
import cell2 from "./emotion-cell-2.webp";
import cell3 from "./emotion-cell-3.webp";
import cell4 from "./emotion-cell-4.webp";
import cell5 from "./emotion-cell-5.webp";
import cell6 from "./emotion-cell-6.webp";
import cell7 from "./emotion-cell-7.webp";
import cell8 from "./emotion-cell-8.webp";
import cell9 from "./emotion-cell-9.webp";
import cell10 from "./emotion-cell-10.webp";
import cell11 from "./emotion-cell-11.webp";
import cell12 from "./emotion-cell-12.webp";
import cell13 from "./emotion-cell-13.webp";
import cell14 from "./emotion-cell-14.webp";
import cell15 from "./emotion-cell-15.webp";
import cell16 from "./emotion-cell-16.webp";
import cell17 from "./emotion-cell-17.webp";
import cell18 from "./emotion-cell-18.webp";

export const characters = {
  squirrel: {
    sit: squirrelSit,
    wave: squirrelWave,
    acorn: squirrelAcorn,
    sticker: squirrelSticker,
    sleep: squirrelSleep,
    jump: squirrelJump,
  },
  redPanda: {
    sit: redPandaSit,
    wave: redPandaWave,
    acorn: redPandaAcorn,
    sticker: redPandaSticker,
    sleep: redPandaSleep,
    jump: redPandaJump,
  },
  /** Bonus stickers with the lettering removed; the UI writes the words beside them. */
  bonus: { early: bonusEarly, more: bonusMore, redPanda: bonusRedPanda },
  /** Five acorn stickers: plain, face, two acorns, sprout, golden. */
  acorns: [acorn1, acorn2, acorn3, acorn4, acorn5],
} as const;

/**
 * The squirrel's faces on a pastel circle (256x256, transparent corners), in the original order of the default emotions.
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
  emotion9,
  emotion10,
  emotion11,
  emotion12,
  emotion13,
  emotion14,
  emotion15,
  emotion16,
  emotion17,
  emotion18,
] as const;

/**
 * The same faces for a small circle (96x96, the head only on the same pastel, no hearts, flames, clouds or
 * cups): a calendar cell is 20px, a row of a list 28px. Same order as `emotionFaces`.
 */
export const emotionCellFaces = [
  cell1,
  cell2,
  cell3,
  cell4,
  cell5,
  cell6,
  cell7,
  cell8,
  cell9,
  cell10,
  cell11,
  cell12,
  cell13,
  cell14,
  cell15,
  cell16,
  cell17,
  cell18,
] as const;
