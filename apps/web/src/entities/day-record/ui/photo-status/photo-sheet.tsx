import type { ReactNode } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";

export interface PhotoSheetProps {
  readonly date: LocalDate;
  /** The photo it is open on; closed while `undefined`. */
  readonly openId: string | undefined;
  /** `다음 사진` and `첫 사진` ask for another photo of the day; `undefined` closes it. */
  readonly onOpenId: (id: string | undefined) => void;
  /** `다른 사진 고르기` was kept: `to` stands where `from` stood. */
  readonly onReplaced: (from: string, to: string) => void;
  /** `지우기` was confirmed, told while `id` is still drawn: the screen finds where the focus goes. */
  readonly onErase: (id: string) => void;
}

/** Why one photo did not get on, and what can be done with it; `지우기` asks once more inside it. */
export const PhotoSheet: (props: PhotoSheetProps) => ReactNode = () => null;
