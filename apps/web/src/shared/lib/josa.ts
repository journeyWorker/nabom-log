/**
 * Korean particles that follow the sound a word ends on. One function decides it: `lastSound`. A digit is read as the
 * Korean number (`26` ends on 육, a final consonant), because a date like `11/26` is spoken that way.
 */
import { m, type Say } from "../i18n/index.ts";

export type Ending = "vowel" | "rieul" | "consonant";

/** The final consonant of each digit read in Korean: 영 일 이 삼 사 오 육 칠 팔 구. */
const DIGIT_ENDING: Readonly<Record<string, Ending>> = {
  "0": "consonant",
  "1": "rieul",
  "2": "vowel",
  "3": "consonant",
  "4": "vowel",
  "5": "vowel",
  "6": "consonant",
  "7": "rieul",
  "8": "rieul",
  "9": "vowel",
};

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;
const RIEUL = 8;

/** How the last character of `text` ends: no final consonant, ㄹ, or another final consonant. */
export const lastSound = (text: string): Ending => {
  const last = text.trim().at(-1);
  if (last === undefined) return "vowel";
  const digit = DIGIT_ENDING[last];
  if (digit !== undefined) return digit;
  const code = last.codePointAt(0) ?? 0;
  if (code < HANGUL_START || code > HANGUL_END) return "vowel";
  const final = (code - HANGUL_START) % 28;
  if (final === 0) return "vowel";
  return final === RIEUL ? "rieul" : "consonant";
};

const pick = (text: string, after: Say, otherwise: Say): string =>
  (lastSound(text) === "consonant" ? after : otherwise)();

/** The particle meaning "to/by" after a word: it is the one with the final consonant, except after ㄹ. */
export const euro = (text: string): string =>
  pick(text, m.josa_euro_after_consonant, m.josa_euro_otherwise);

/** The object particle. */
export const eul = (text: string): string =>
  pick(text, m.josa_eul_after_consonant, m.josa_eul_otherwise);

/** The topic particle. */
export const eun = (text: string): string =>
  pick(text, m.josa_eun_after_consonant, m.josa_eun_otherwise);

/** The subject particle. */
export const iga = (text: string): string =>
  pick(text, m.josa_iga_after_consonant, m.josa_iga_otherwise);
