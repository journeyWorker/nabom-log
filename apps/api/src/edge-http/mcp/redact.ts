/**
 * The texts a person writes of their own days (the line, the diary, the memo and the lead lines of the diary on a moment)
 * are the ones a model provider would read through an MCP client. On MCP they are in an answer only when the call asked
 * for them (`include: ["line"]`, `["diary"]`, `["memo"]`); otherwise there is how long they are. The table below is the
 * one place that says which field is which text and what stands for it. HTTP and the CLI keep the contract's own answers.
 * A plan has a `memo` too, which its reads answer whole: the day's is told from it by the collection.
 */
const TEXT_REQUESTS = ["line", "diary", "memo"] as const;
type TextRequest = (typeof TEXT_REQUESTS)[number];

export const isTextRequest = (name: string, collection: string | undefined): name is TextRequest =>
  TEXT_REQUESTS.some((candidate) => candidate === name) &&
  (name !== "memo" || collection === "days");

/** A field that holds a text: what asks for it, and the member that stands for it when it was not asked for. */
const TEXT_FIELDS: Readonly<
  Record<
    string,
    {
      readonly asked: TextRequest;
      readonly stands: string;
      readonly size: (text: unknown) => number | undefined;
    }
  >
> = {
  line: { asked: "line", stands: "lineLength", size: (text) => lengthOf(text) },
  diary: { asked: "diary", stands: "diaryLength", size: (text) => lengthOf(text) },
  diaryLines: {
    asked: "diary",
    stands: "diaryLineCount",
    size: (lines) => (Array.isArray(lines) ? lines.length : undefined),
  },
  memo: { asked: "memo", stands: "memoLength", size: (text) => lengthOf(text) },
};

const lengthOf = (text: unknown): number | undefined =>
  typeof text === "string" ? Array.from(text).length : undefined;

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const redactTexts = (
  value: unknown,
  asked: ReadonlySet<string>,
  collection: string | undefined,
): unknown => {
  if (Array.isArray(value)) return value.map((each) => redactTexts(each, asked, collection));
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, member]): Array<[string, unknown]> => {
      const field =
        Object.hasOwn(TEXT_FIELDS, name) && (name !== "memo" || collection === "days")
          ? TEXT_FIELDS[name]
          : undefined;
      const size = field?.size(member);
      if (field !== undefined && size !== undefined && !asked.has(field.asked))
        return [[field.stands, size]];
      return [[name, redactTexts(member, asked, collection)]];
    }),
  );
};
