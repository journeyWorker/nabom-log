import { weekdayOf } from "../calendar.ts";
import type { RainKind } from "./rain.ts";

const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"] as const;

/** A notice as it is said: which plan, which day and at what time, and rain or snow. */
export interface RainNoticeLine {
  readonly title: string;
  readonly on: string;
  readonly start?: string;
  readonly kind: RainKind;
}

const kindWord = (kind: RainKind): string =>
  kind === "rain" ? "비" : kind === "snow" ? "눈" : "비나 눈";

/**
 * What the notice says, in the words of docs/design/service-v3/05-voice.md 5.4: for one plan the title is its first
 * sentence and the question is the body; for several the nearest is named and the others are counted, and there is no
 * question to ask. The same words are the line in the app.
 */
export const rainNoticeText = (
  lines: ReadonlyArray<RainNoticeLine>,
): { readonly title: string; readonly body?: string } | undefined => {
  const sorted = lines.toSorted((a, b) =>
    a.on === b.on ? (a.start ?? "").localeCompare(b.start ?? "") : a.on < b.on ? -1 : 1,
  );
  const first = sorted[0];
  if (first === undefined) return undefined;
  const day = WEEKDAYS[weekdayOf(first.on)] ?? "";
  if (sorted.length > 1)
    return {
      title: `${day} '${first.title}' 외 ${sorted.length - 1}개에 ${kindWord(first.kind)} 소식이 있어요.`,
    };
  if (first.kind === "snow")
    return { title: `${day} '${first.title}' 시간에 눈이 온대요.`, body: "옮길까요?" };
  return {
    title: `${day} '${first.title}'에 ${kindWord(first.kind)} 소식이 있어요.`,
    body: "다른 날로 옮길까요?",
  };
};
