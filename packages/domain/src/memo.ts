import { Schema } from "effect";

/** A note, on a plan or on a day: several lines, two thousand characters at most. */
export const MEMO_MAX = 2000;
export const Memo = Schema.String.check(Schema.isMaxLength(MEMO_MAX));
