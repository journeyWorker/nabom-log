import type { FeedbackContext } from "./context.ts";
import type { FeedbackKind } from "./values.ts";

/** What a report is called in the issue's title. */
const KIND_WORDS: Readonly<Record<FeedbackKind, string>> = { idea: "제안", bug: "불편" };

/** The labels of an issue made from a report: where it came from, and what kind it is. */
export const labelsOf = (kind: FeedbackKind): ReadonlyArray<string> => ["from-app", `kind:${kind}`];

/** The one name every report is sent under: the issue never says who the person is. */
export const SENDER_ALIAS = "사용자 A";

const TITLE_MAX = 80;

/** The first line of what the person wrote, as the list of their reports shows it. */
export const firstLineOf = (text: string): string => {
  const line = text.split(/\r\n|\r|\n/).find((each) => each.trim() !== "") ?? "";
  return line.trim();
};

/** The issue's title: the kind and the first line, cut where a title stays one line. */
export const issueTitle = (kind: FeedbackKind, text: string): string => {
  const line = firstLineOf(text);
  const cut =
    Array.from(line).length > TITLE_MAX
      ? `${Array.from(line).slice(0, TITLE_MAX).join("")}…`
      : line;
  return `${KIND_WORDS[kind]}: ${cut}`;
};

/** What tells one report's issue from every other, so that making it twice finds the first. */
export const markerOf = (id: string): string => `<!-- nabom-feedback:${id} -->`;

const yesNo = (value: boolean): string => (value ? "예" : "아니요");

const failureLine = (context: FeedbackContext): string =>
  context.failures.length === 0
    ? "없음"
    : context.failures.map((failure) => `\`${failure.code}\` (${failure.requestId})`).join(", ");

/**
 * The issue's body, from one template: what the person wrote, then the screen, the app and the device, the latest
 * failures, who sent it and the marker. Nothing else of the person goes in; the context has no field for it.
 */
export const issueBody = (id: string, text: string, context: FeedbackContext): string => {
  const { app, device } = context;
  return [
    text.trim(),
    "",
    "---",
    `- 화면: \`${context.screen}\``,
    `- 앱: ${app.build} (계약 ${app.contract})`,
    `- 기기: ${device.os} ${device.osVersion}, 설치한 앱 ${yesNo(device.installed)}, 저장소 영속 ${yesNo(device.persisted)}, ${device.screen.width}×${device.screen.height}, ${device.language}, ${device.timeZone}`,
    `- 올리지 못한 기록: ${context.unsent}건`,
    `- 최근 실패: ${failureLine(context)}`,
    `- 보낸 사람: ${SENDER_ALIAS}`,
    "",
    markerOf(id),
    "",
  ].join("\n");
};
