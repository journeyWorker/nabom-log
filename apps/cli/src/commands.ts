import {
  answer,
  type AnyDefinedError,
  type AnyOperation,
  CoreErrors,
  defineOperation,
  planDigest,
  report,
  requires,
} from "@monotide/atip";
import { jsonArgument } from "@monotide/atip/effect";
import { type ContractOperation, isRecord } from "@nabom/contract";
import { Effect, Ref, Result, Schema } from "effect";
import { Base64Url } from "effect/encoding";
import type { HttpClient } from "effect/http";
import { Api, call, MadeKey } from "./client.ts";
import { rowOfFailure, rowOf, ServerUnavailable, TodayRequired } from "./failures.ts";
import { foldInput } from "./fold.ts";
import { DAY, todayHere, UUID_V7, uuidV7 } from "./ids.ts";

/** What the commands need: the server, its transport, and where a made key is told. */
export type Requires = Api | HttpClient.HttpClient | MadeKey;

/** The standard verbs of atip: a command of another verb says what it acts on. */
const STANDARD_VERBS: ReadonlyArray<string> = ["list", "get", "create", "update", "delete"];

/** The summaries of the commands whose words are not the operation's: they say what is done without the other word. */
const SUMMARIES: Readonly<Record<string, string>> = {
  "plan-series.stop":
    "Stop a repeat from a day on (or all of it); the past stays, and so does what is done or moved on the days it no longer makes",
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

const outputOf = (operation: ContractOperation) => {
  const { output } = operation.spec;
  if (!isDataSchema(output)) throw new Error(`${operation.name} has no output schema`);
  return output;
};

/** Whether the operation is for a person's own records: it needs a token. */
const isMember = (operation: ContractOperation): boolean =>
  !operation.spec.audience.includes("anyone");

/** The operation's id in atip: the command words. */
const idOf = (operation: ContractOperation): string => operation.cli.join(".");

/** What atip is told of every operation: its id, its summary and, for an action on a collection, what it acts on. */
const told = (operation: ContractOperation, on: "collection" | "item") => {
  const id = idOf(operation);
  const [, verb] = operation.cli;
  return {
    operation: id,
    summary: SUMMARIES[id] ?? operation.spec.summary,
    ...(verb === undefined || STANDARD_VERBS.includes(verb) ? {} : { on }),
    schemaVersion: operation.spec.schemaVersion,
  };
};

/** The codes a command may answer: those of the failures its operation declares, and the transport's. */
const errorsOf = (
  operation: ContractOperation,
  ...extra: ReadonlyArray<AnyDefinedError>
): ReadonlyArray<AnyDefinedError> => {
  const noRoute = rowOf("ROUTE_NOT_FOUND");
  if (noRoute === undefined) throw new Error("ROUTE_NOT_FOUND is not registered");
  return [...operation.spec.errors.map(rowOfFailure), ServerUnavailable, noRoute, ...extra];
};

const Page = Schema.Struct({
  items: Schema.Array(Schema.Unknown),
  nextCursor: Schema.optionalKey(Schema.String),
});

/** A cursor nabom prints: the server's, bound to the command and arguments it was answered for. */
const Bound = Schema.fromJsonString(
  Schema.Struct({ cursor: Schema.String, binding: Schema.String }),
);
const decodeBound = Schema.decodeResult(Bound);
const encodeBound = Schema.encodeEffect(Bound);

/** The server's cursor inside a printed one, or why it is refused. */
const unbind = (printed: string, binding: string) => {
  const bound = Result.flatMap(Base64Url.decodeString(printed), decodeBound);
  if (Result.isSuccess(bound) && bound.success.binding === binding)
    return Effect.succeed(bound.success.cursor);
  return CoreErrors.CURSOR_INVALID.fail({
    message: "the cursor was not issued by this command for these arguments",
    field: "/cursor",
    reason: Result.isSuccess(bound) ? "ARGUMENTS_CHANGED" : "FOREIGN",
    hint: { text: "Continue with the step of meta.next of the page that issued the cursor" },
  });
};

/** `-on` is `on`, newest first. */
const sortOf = (path: string) =>
  path.startsWith("-") ? { field: path.slice(1), dir: "desc" } : { field: path, dir: "asc" };

/** `<collection> list`: the query object by `--filter`, `--sort`, `--include`, the paging by `--limit` and `--cursor`. */
const listOperation = (operation: ContractOperation) => {
  const query = operation.collectionSpec?.query;
  if (query === undefined)
    throw new Error(`${operation.name} lists a collection that has no query registry`);
  const output = outputOf(operation);
  const member = isMember(operation);
  return defineOperation(
    {
      ...told(operation, "collection"),
      effect: "read",
      input: Schema.Struct({
        limit: Schema.optionalKey(
          Schema.Int.check(
            Schema.isGreaterThanOrEqualTo(1),
            Schema.isLessThanOrEqualTo(query.maxLimit),
          ).annotate({ description: "The most items one page holds", cli: { valueName: "N" } }),
        ),
        cursor: Schema.optionalKey(
          Schema.String.annotate({
            description: "Continue after the page that issued it",
            cli: { valueName: "CURSOR" },
          }),
        ),
        filter: Schema.optionalKey(
          jsonArgument({ type: "object" }).annotate({
            description:
              'The query\'s where: a JSON object in MongoDB\'s grammar, e.g. \'{"on":{"$gte":"2026-11-01"}}\'',
            cli: { valueName: "JSON" },
          }),
        ),
        sort: Schema.optionalKey(
          Schema.Array(Schema.String).annotate({
            description: "The fields to sort by, the first first; -field for descending",
            cli: { commaList: true, valueName: "PATHS" },
          }),
        ),
        // a collection with no relation has nothing to include
        ...(query.include.length === 0
          ? {}
          : {
              include: Schema.optionalKey(
                jsonArgument({ type: "object" }).annotate({
                  description: `The relations to expand, one key each: ${query.include.join(", ")}`,
                  cli: { valueName: "JSON" },
                }),
              ),
            }),
      }),
      outputs: [report(pascal(operation.cli), output)],
      errors: errorsOf(operation),
      examples: [{ limit: Math.min(20, query.maxLimit) }],
    },
    ({ call: request, input }) =>
      Effect.gen(function* () {
        // every argument but the page's own: the same list, whatever the page's size
        const { limit: _limit, cursor: _cursor, ...listed } = request.request;
        const binding = planDigest({ operation: request.operation, arguments: listed });
        const backend =
          input.cursor === undefined ? undefined : yield* unbind(input.cursor, binding);
        const { include } = input;
        const body = {
          ...(input.filter === undefined ? {} : { where: input.filter }),
          ...(input.sort === undefined ? {} : { sort: input.sort.map(sortOf) }),
          ...(isRecord(include) ? { include: Object.keys(include) } : {}),
        };
        const queried = Object.keys(body).length > 0;
        const method = queried ? "QUERY" : "GET";
        const route = operation.routes.find((candidate) => candidate.method === method);
        if (route === undefined)
          return yield* Effect.die(new Error(`${operation.name} has no ${method} route`));
        const data = yield* call({
          method,
          path: route.path,
          search: [
            ...(input.limit === undefined ? [] : [["limit", String(input.limit)] as const]),
            ...(backend === undefined ? [] : [["cursor", backend] as const]),
          ],
          ...(queried ? { body } : {}),
          member,
          output,
        });
        const page = yield* Effect.orDie(Schema.decodeUnknownEffect(Page)(data));
        if (page.nextCursor === undefined)
          return answer(data, { page: { returned: page.items.length } });
        const nextCursor = Base64Url.encode(
          yield* Effect.orDie(encodeBound({ cursor: page.nextCursor, binding })),
        );
        return answer(
          { ...page, nextCursor },
          { page: { returned: page.items.length, nextCursor } },
        );
      }),
  );
};

/**
 * `event summarize --after SEQ`: the one read whose input is a fixed shape. The registry allows `where.seq.$gt` and
 * `groupBy: ["scope"]` and nothing else, so the option builds exactly that.
 */
const summarizeOperation = (operation: ContractOperation) => {
  const output = outputOf(operation);
  const [route] = operation.routes;
  if (route === undefined) throw new Error(`${operation.name} has no route`);
  return defineOperation(
    {
      ...told(operation, "collection"),
      effect: "read",
      input: Schema.Struct({
        after: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({
          description: "The last position you have seen: only the events after it are counted",
          cli: { valueName: "SEQ" },
        }),
      }),
      outputs: [report(pascal(operation.cli), output)],
      errors: errorsOf(operation),
      examples: [{ after: 0 }],
    },
    ({ input }) =>
      call({
        method: route.method === "GET" ? "GET" : "QUERY",
        path: route.path,
        search: [],
        body: { where: { seq: { $gt: input.after } }, groupBy: ["scope"] },
        member: isMember(operation),
        output,
      }),
  );
};

/** One effect of a destructive command, as its preview shows it. */
const PlanEffect = Schema.Struct({
  action: Schema.String,
  target: Schema.String,
  detail: Schema.String,
});

/**
 * Any other operation: its input folded into operands and options (`fold.ts`), sent as the route's method. A write
 * sends its `--idempotency-key` as `Idempotency-Key`. A command that cannot be undone is atip's destructive exchange:
 * without `--commit` it only previews, and the server is not called.
 */
const recordOperation = (operation: ContractOperation) => {
  const output = outputOf(operation);
  const [route] = operation.routes;
  if (route === undefined) throw new Error(`${operation.name} has no route`);
  const keyed = operation.spec.key === "required";
  const folded = foldInput(operation, route.path);
  const member = isMember(operation);
  const destructive = operation.spec.effect === "destructive";
  const fields: Record<string, Schema.Top> = {
    ...folded.fields,
    ...(keyed
      ? {
          idempotencyKey: Schema.optionalKey(
            Schema.String.check(Schema.isPattern(UUID_V7)).annotate({
              description: "The idempotency key: the same key again is the same command",
              defaultNote: "made by nabom (a UUIDv7) and printed",
              cli: { valueName: "KEY" },
            }),
          ),
        }
      : {}),
    ...(destructive
      ? {
          commit: Schema.optionalKey(
            Schema.Boolean.annotate({ description: "Carry out the plan of a preview" }),
          ),
          planDigest: Schema.optionalKey(
            Schema.String.annotate({
              description: "The digest of the preview that --commit carries out",
              cli: { valueName: "DIGEST" },
            }),
          ),
        }
      : {}),
  };
  const run = Effect.fn("Cli.record")(function* (input: Readonly<Record<string, unknown>>) {
    const given = input["idempotencyKey"];
    const seed = typeof given === "string" ? given : yield* uuidV7;
    // a write without a key gets one made here, told so that a retry can repeat it
    if (keyed && typeof given !== "string") yield* Ref.set(yield* MadeKey, seed);
    const today = !folded.takesToday
      ? undefined
      : typeof input["today"] === "string"
        ? input["today"]
        : yield* todayHere;
    const { path, body } = folded.request(input, { seed, today });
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
  const name = pascal(operation.cli);
  const spec = {
    ...told(operation, folded.operands.length === 0 ? "collection" : "item"),
    input: Schema.Struct(fields),
    errors: errorsOf(operation, ...(folded.takesToday ? [TodayRequired] : [])),
    examples: [folded.example],
    ...(folded.dayId
      ? {
          validators: [
            {
              arguments: ["id"],
              error: CoreErrors.INPUT_INVALID,
              description: "The id of a day is the day, YYYY-MM-DD",
              rejects: [{ ...folded.example, id: "yesterday" }],
              check: (input: Readonly<Record<string, unknown>>) =>
                typeof input["id"] === "string" && !DAY.test(input["id"])
                  ? {
                      message: "id is a day, YYYY-MM-DD",
                      reason: "INVALID_VALUE",
                      field: "/id",
                    }
                  : undefined,
            },
          ],
        }
      : {}),
  };
  if (operation.spec.effect === "read")
    return defineOperation(
      {
        ...spec,
        effect: "read",
        constraints: folded.constraints,
        outputs: [report(name, output)],
      },
      ({ input }) => run(input),
    );
  if (operation.spec.effect === "write")
    return defineOperation(
      {
        ...spec,
        effect: "write",
        idempotency: "replay-safe",
        constraints: folded.constraints,
        outputs: [report(name, output)],
      },
      ({ input }) => run(input),
    );
  // nothing is asked of the server: the effect is named by the command and its target
  const effectsOf = (input: Readonly<Record<string, unknown>>) => [
    {
      action: operation.cli.join(" "),
      target: folded.operands.map((operand) => String(input[operand])).join(" ") || operation.name,
      detail: SUMMARIES[idOf(operation)] ?? operation.spec.summary,
    },
  ];
  return defineOperation(
    {
      ...spec,
      effect: "destructive",
      idempotency: "replay-safe",
      constraints: [
        ...folded.constraints,
        requires("commit", ["planDigest"]),
        requires("planDigest", ["commit"]),
      ],
      outputs: [
        report(
          name,
          Schema.Struct({
            planDigest: Schema.String,
            effects: Schema.Array(PlanEffect),
            committed: Schema.Boolean,
            result: Schema.optionalKey(output),
          }),
        ),
      ],
    },
    {
      plan: ({ input }) => Effect.succeed({ data: {}, effects: effectsOf(input) }),
      commit: ({ input }) =>
        // the committed report names the plan it carried out: atip adds `committed` and no digest
        Effect.map(run(input), (result) => ({
          planDigest: input["planDigest"],
          effects: effectsOf(input),
          result,
        })),
    },
  );
};

/**
 * The atip operation of one operation of the contract. A list read is `list`, the event summary is its fixed shape,
 * every other operation folds its input Schema (`recordOperation`).
 */
export const operationOf = (operation: ContractOperation): AnyOperation<Requires> => {
  if (operation.name === "events.summarize") return summarizeOperation(operation);
  if (
    operation.spec.effect === "read" &&
    operation.verb === "list" &&
    operation.collection !== undefined
  )
    return listOperation(operation);
  return recordOperation(operation);
};
