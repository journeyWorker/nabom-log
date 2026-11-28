import {
  type AnyCommand,
  type AnyDefinedError,
  defineCommand,
  json,
  type PlanEffect,
  PreviewMembers,
  report,
} from "@journeykit/atip";
import type { ContractOperation } from "@nabom/contract";
import { Effect, Schema } from "effect";
import { call } from "./client.ts";
import { REGISTRY, TodayRequired } from "./failures.ts";
import { foldInput, type OptionSchema } from "./fold.ts";
import { todayHere, UUID_V7, uuidV7 } from "./ids.ts";
import { TOOL_NAME } from "./identity.ts";

const nonEmpty = <A>(list: ReadonlyArray<A>, what: string): readonly [A, ...Array<A>] => {
  const [first, ...rest] = list;
  if (first === undefined) throw new Error(`${what} is empty: a command needs at least one`);
  return [first, ...rest];
};

const pascal = (words: ReadonlyArray<string>): string =>
  words
    .flatMap((word) => word.split("-"))
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("");

/**
 * The schemas of a spec describe data and need no service. The type of a spec's `output` is the widest one
 * (`Schema.Top`), so this is where that fact is taken on trust.
 */
const isDataSchema = (_schema: Schema.Top): _schema is Schema.Top & Schema.Decoder<unknown> => true;

/** The registry rows of the failure classes an operation declares: the class's code is the row that carries it. */
const errorsOf = (operation: ContractOperation): ReadonlyArray<AnyDefinedError> =>
  operation.spec.errors.map((failure) => {
    const row = REGISTRY.find((candidate) =>
      candidate.carriers.some((carrier) => carrier === failure),
    );
    if (row === undefined)
      throw new Error(`${operation.name} declares a failure with no registered code`);
    return row;
  });

/** Whether the operation is for a person's own records: it needs a token. */
const isMember = (operation: ContractOperation): boolean =>
  !operation.spec.audience.includes("anyone");

const outputOf = (operation: ContractOperation) => {
  const { output } = operation.spec;
  if (!isDataSchema(output)) throw new Error(`${operation.name} has no output schema`);
  return output;
};

const pathOf = (operation: ContractOperation): readonly [string, ...Array<string>] =>
  nonEmpty(operation.cli, `${operation.name}'s command words`);

/** The examples of the spec when it has some, else the command line that fills the required arguments. */
const examplesOf = (
  operation: ContractOperation,
  derived: ReadonlyArray<string>,
): readonly [string, ...Array<string>] =>
  operation.spec.examples.length > 0
    ? nonEmpty(operation.spec.examples, `${operation.name}'s examples`)
    : [[TOOL_NAME, ...operation.cli, ...derived, "--json"].join(" ")];

const Where = json(Schema.Record(Schema.String, Schema.Json)).annotate({
  valueName: "JSON",
  description:
    'The query\'s where: a JSON object in MongoDB\'s grammar, e.g. \'{"on":{"$gte":"2026-11-01"}}\'',
});

const Sort = json(
  Schema.Array(Schema.Struct({ field: Schema.String, dir: Schema.Literals(["asc", "desc"]) })),
).annotate({ valueName: "JSON", description: "The query's sort: a JSON array of {field, dir}" });

/** `nabom <collection> list`: the query object by `--filter`, `--sort`, `--include`, the paging by `--limit` and `--cursor`. */
const listCommand = (operation: ContractOperation) => {
  const query = operation.collectionSpec?.query;
  if (query === undefined)
    throw new Error(`${operation.name} lists a collection that has no query registry`);
  const output = outputOf(operation);
  const member = isMember(operation);
  return defineCommand(
    {
      path: pathOf(operation),
      summary: operation.spec.summary,
      effect: { kind: "read" },
      input: Schema.Struct({
        limit: Schema.optionalKey(
          Schema.Int.check(
            Schema.isGreaterThanOrEqualTo(1),
            Schema.isLessThanOrEqualTo(query.maxLimit),
          ).annotate({
            valueName: "N",
            description: "The most items one page holds",
          }),
        ),
        cursor: Schema.optionalKey(
          Schema.String.annotate({
            valueName: "CURSOR",
            description: "Continue after the page that issued it",
          }),
        ),
        filter: Schema.optionalKey(Where),
        sort: Schema.optionalKey(Sort),
        include: Schema.optionalKey(
          Schema.Array(Schema.String).annotate({
            valueName: "RELATION",
            description: "A relation to expand; repeat it for several",
          }),
        ),
      }),
      outputs: [report(pascal(operation.cli), operation.spec.schemaVersion, output)],
      errors: errorsOf(operation),
      examples: examplesOf(operation, ["--limit", String(Math.min(20, query.maxLimit))]),
    },
    (args) => {
      const body = {
        ...(args.filter === undefined ? {} : { where: args.filter }),
        ...(args.sort === undefined ? {} : { sort: args.sort }),
        ...(args.include === undefined ? {} : { include: args.include }),
      };
      const queried = Object.keys(body).length > 0;
      const method = queried ? "QUERY" : "GET";
      const route = operation.routes.find((candidate) => candidate.method === method);
      if (route === undefined)
        return Effect.die(new Error(`${operation.name} has no ${method} route`));
      return call({
        method,
        path: route.path,
        search: [
          ...(args.limit === undefined ? [] : [["limit", String(args.limit)] as const]),
          ...(args.cursor === undefined ? [] : [["cursor", args.cursor] as const]),
        ],
        ...(queried ? { body } : {}),
        member,
        output,
      });
    },
  );
};

/**
 * `nabom event summarize --after SEQ`: the one read whose input is a fixed shape. The registry allows `where.seq.$gt`
 * and `groupBy: ["scope"]` and nothing else, so the option builds exactly that.
 */
const summarizeCommand = (operation: ContractOperation) => {
  const output = outputOf(operation);
  const [route] = operation.routes;
  if (route === undefined) throw new Error(`${operation.name} has no route`);
  return defineCommand(
    {
      path: pathOf(operation),
      summary: operation.spec.summary,
      effect: { kind: "read" },
      input: Schema.Struct({
        after: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({
          valueName: "SEQ",
          description: "The last position you have seen: only the events after it are counted",
        }),
      }),
      outputs: [report(pascal(operation.cli), operation.spec.schemaVersion, output)],
      errors: errorsOf(operation),
      examples: examplesOf(operation, ["--after", "0"]),
    },
    (args) =>
      call({
        method: route.method === "GET" ? "GET" : "QUERY",
        path: route.path,
        search: [],
        body: { where: { seq: { $gt: args.after } }, groupBy: ["scope"] },
        member: isMember(operation),
        output,
      }),
  );
};

/** What a commit of a destructive command would do: one effect, named by the command and its target. */
const effectsOf = (
  operation: ContractOperation,
  operands: ReadonlyArray<unknown>,
): ReadonlyArray<PlanEffect> => [
  {
    action: operation.cli.join(" "),
    target: operands.length === 0 ? operation.name : operands.map(String).join(" "),
    detail: operation.spec.summary,
  },
];

/**
 * Any other operation: its input folded into operands and options (`fold.ts`), sent as the route's method. A write
 * sends its `--operation` key as `Idempotency-Key`. A command that cannot be undone is atip's destructive exchange
 * (spec 11): without `--commit` it only previews, and the server is not called.
 */
const recordCommand = (operation: ContractOperation) => {
  const output = outputOf(operation);
  const [route] = operation.routes;
  if (route === undefined) throw new Error(`${operation.name} has no route`);
  const keyed = operation.spec.key === "required";
  const folded = foldInput(operation, route.path);
  const member = isMember(operation);
  const fields: Record<string, OptionSchema> = {
    ...folded.fields,
    ...(keyed
      ? {
          operation: Schema.optionalKey(
            Schema.String.check(Schema.isPattern(UUID_V7)).annotate({
              valueName: "KEY",
              description: "The idempotency key: the same key again is the same command",
              defaultNote: "made by nabom (a UUIDv7) and printed",
            }),
          ),
        }
      : {}),
  };
  const send = Effect.fn("Cli.record")(function* (
    args: Readonly<Record<string, unknown>>,
    operands: ReadonlyArray<unknown>,
  ) {
    const given = args["operation"];
    const seed = typeof given === "string" ? given : yield* uuidV7;
    const today = !folded.takesToday
      ? undefined
      : typeof args["today"] === "string"
        ? args["today"]
        : yield* todayHere;
    const { path, body } = folded.request(args, operands, { seed, today });
    return yield* call({
      method: route.method,
      path,
      search: [],
      ...(route.method === "GET" ? {} : { body }),
      ...(keyed ? { key: seed } : {}),
      member,
      output,
    });
  });
  const common = {
    path: pathOf(operation),
    summary: operation.spec.summary,
    operands: folded.operands,
    input: Schema.Struct(fields),
    constraints: folded.constraints,
    errors: [...errorsOf(operation), ...(folded.takesToday ? [TodayRequired] : [])],
    examples: examplesOf(operation, folded.example),
  };
  const name = pascal(operation.cli);
  if (operation.spec.effect === "read")
    return defineCommand(
      {
        ...common,
        effect: { kind: "read" },
        outputs: [report(name, operation.spec.schemaVersion, output)],
      },
      (args) => send(args, args.operands),
    );
  if (operation.spec.effect === "destructive")
    return defineCommand(
      {
        ...common,
        effect: { kind: "destructive", idempotency: "replay-safe" },
        outputs: [
          report(
            name,
            operation.spec.schemaVersion,
            Schema.Struct({ ...PreviewMembers, result: Schema.optionalKey(output) }),
          ),
        ],
      },
      {
        plan: (args) => Effect.succeed({ effects: effectsOf(operation, args.operands) }),
        commit: (args, plan) =>
          send(args, args.operands).pipe(
            Effect.map((result) => ({
              planDigest: plan.digest,
              effects: plan.effects,
              committed: true,
              result,
            })),
          ),
      },
    );
  return defineCommand(
    {
      ...common,
      effect: { kind: "write", idempotency: "replay-safe" },
      outputs: [report(name, operation.spec.schemaVersion, output)],
    },
    (args) => send(args, args.operands),
  );
};

/**
 * The command of one operation. A list read is `list`, the event summary is its fixed shape, every other operation
 * folds its input Schema (`recordCommand`).
 */
export const commandOf = (operation: ContractOperation): AnyCommand => {
  if (operation.name === "events.summarize") return summarizeCommand(operation);
  if (
    operation.spec.effect === "read" &&
    operation.verb === "list" &&
    operation.collection !== undefined
  )
    return listCommand(operation);
  return recordCommand(operation);
};
