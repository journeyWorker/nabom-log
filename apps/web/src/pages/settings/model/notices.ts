import type { Notice } from "~/shared/pwa/index.ts";

/** One line of the list: a package, and the others of the same source under the same licence and the same text. */
export interface NoticeGroup extends Notice {
  readonly others: ReadonlyArray<Notice>;
}

/** A package once: two versions of it can ship. */
export const keyOf = ({ name, version }: Notice): string =>
  version === undefined ? name : `${name}@${version}`;

/** `4.57.0 · MPL-2.0`; what has no version is its licence alone. */
export const factsOf = ({ version, license }: Notice): string =>
  version === undefined ? license : `${version} · ${license}`;

const { compare } = new Intl.Collator("en", { numeric: true });
/** A name as it is looked for: `@date-fns/tz` stands by `date-fns`. */
const bare = (name: string): string => name.replace(/^@/, "");
const byName = (a: Notice, b: Notice): number =>
  compare(bare(a.name), bare(b.name)) || compare(a.version ?? "", b.version ?? "");

/** The notices as the list shows them, by name. A group stands under the first of its names. */
export const groupNotices = (notices: ReadonlyArray<Notice>): ReadonlyArray<NoticeGroup> => {
  const groups = new Map<string, NoticeGroup & { readonly others: Array<Notice> }>();
  for (const notice of notices.toSorted(byName)) {
    const same = `${notice.source}\n${notice.license}\n${notice.text}`;
    const group = groups.get(same);
    if (group === undefined) groups.set(same, { ...notice, others: [] });
    else group.others.push(notice);
  }
  return [...groups.values()];
};

/** A line this long was broken by the file's own width, not by its writer. */
const WRAPPED = 55;
/** What begins a line of its own: the mark of a list (`*`, `(a)`, `iv.`, `1.2.`), a rule, a copyright (`Copyright (C)`, not the word in a sentence). */
const STARTS =
  /^\s*(?:[-*•]|\(?(?:[a-z]|[ivx]{1,4}|\d+(?:\.\d+)*)[.)])(?:\s|$)|^\s*(?:[-*=_]{3,}|copyright \(c\))/i;
/** What nothing runs on from: a rule, the line of a copyright (its mark or its year follows; in a sentence neither does). */
const ENDS = /^\s*(?:[-*=_]{3,}|copyright\s+(?:\(c\)|©|\d{4}))/i;

/** A licence's text by its paragraphs: a line the file broke at its width runs on, every other break is kept. No word changes. */
export const paragraphsOf = (text: string): ReadonlyArray<string> =>
  text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split("\n");
      return lines.reduce((said, line, at) => {
        const before = lines[at - 1];
        if (before === undefined) return line.trim();
        const runsOn =
          before.trimEnd().length >= WRAPPED && !ENDS.test(before) && !STARTS.test(line);
        return `${said}${runsOn ? " " : "\n"}${line.trim()}`;
      }, "");
    })
    .filter((paragraph) => paragraph !== "");
