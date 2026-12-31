import {
  builtin,
  defineCollection,
  defineTool,
  memoryIdempotencyStore,
  type Tool,
} from "@monotide/atip";
import { type ContractOperation, contractOperations, specsOf } from "@nabom/contract";
import pkg from "../package.json" with { type: "json" };
import { operationOf, type Requires } from "./commands.ts";
import { REGISTRY } from "./failures.ts";
import { TOOL_NAME } from "./identity.ts";

export const VERSION: string = pkg.version;

/** The setup the CLI folds: the plugins turned on decide the commands. */
export type CliSetup = Parameters<typeof specsOf>[0];

/** The collection a relation of another name holds the items of. */
const RELATED: Readonly<Record<string, string>> = {
  routines: "routine",
  moods: "emotion",
  photos: "day",
  moments: "day",
};

/** What a `where` field takes, by the contract's type of it. */
const FIELD_TYPES = {
  string: {},
  date: { domain: { format: "date" } },
  int: { valueType: "integer" },
  boolean: { valueType: "boolean" },
} as const;

/** The comparisons of an order: atip holds them to a number and a day. */
const ORDER_OPERATORS: ReadonlyArray<string> = ["$lt", "$lte", "$gt", "$gte"];

/** The query registry of the collection `noun` as atip declares it, from the contract's: none when it has no list. */
const queryOf = (noun: string, operations: ReadonlyArray<ContractOperation>) => {
  const query = operations.find(
    (operation) => operation.cli[0] === noun && operation.verb === "list",
  )?.collectionSpec?.query;
  if (query === undefined) return undefined;
  const names = [...new Set([...Object.keys(query.where), ...query.sort])];
  return {
    fields: names.map((name) => {
      const rule = query.where[name];
      return {
        name,
        ...FIELD_TYPES[rule?.type ?? "string"],
        // a field that is only sorted by has to name an operator all the same
        operators:
          rule === undefined
            ? ["$eq"]
            : rule.operators.filter(
                (operator) => rule.type !== "string" || !ORDER_OPERATORS.includes(operator),
              ),
        ...(query.sort.includes(name) ? { sortable: true as const } : {}),
        help: rule === undefined ? "To sort by" : "To filter by",
      };
    }),
    ...(query.include.length === 0
      ? {}
      : {
          relations: query.include.map((name) => ({ name, collection: RELATED[name] ?? noun })),
        }),
    // the server counts the conditions and the items of a list of its own `where`; these are its bounds
    limits: { depth: 50, conditions: 50, listItems: 50, maxLimit: query.maxLimit },
  };
};

const guideOf = (commands: ReadonlyArray<string>) => {
  const text = [
    "# nabom",
    "",
    "The command line of nabom-log. It calls the service over HTTP: `NABOM_URL` names the server and `NABOM_TOKEN` is the token of your records (make one in the settings of the app).",
    "A write sends an idempotency key: give one with `--idempotency-key`, or nabom makes one and prints it. A command that cannot be undone previews first and is carried out with `--commit --plan-digest`.",
    "Run `nabom schema --json` to see every command; add `--json` to a command for one atip/2 envelope.",
  ];
  return {
    id: TOOL_NAME,
    description: "How nabom is run: its server, its token, its writes and its previews",
    text: text.join("\n"),
    full: [...text, "", "## Commands", "", ...commands.map((words) => `- \`nabom ${words}\``)].join(
      "\n",
    ),
  };
};

/**
 * nabom as an atip tool: a fold over the operations of the plugins in `setup` that are served on the CLI. A plugin that
 * is not in the setup has no command. Pure: nothing is read or called until a command runs.
 */
export const buildTool = (setup: CliSetup): Tool<Requires> => {
  const operations = contractOperations(specsOf(setup)).filter((operation) =>
    operation.spec.surfaces.includes("cli"),
  );
  const nouns = [
    ...new Set(
      operations.flatMap((operation) =>
        operation.cli.length > 1 ? operation.cli.slice(0, 1) : [],
      ),
    ),
  ];
  return defineTool({
    name: TOOL_NAME,
    version: VERSION,
    level: "L2",
    surface: "v1",
    collections: [
      ...nouns.map((noun) => {
        const query = queryOf(noun, operations);
        return defineCollection({
          collection: noun,
          summary: `${noun}: ${operations
            .filter((operation) => operation.cli[0] === noun)
            .map((operation) => operation.cli[1])
            .join(", ")}`,
          ...(query === undefined ? {} : { query }),
        });
      }),
      builtin.skills,
    ],
    operations: [
      builtin.schema,
      ...operations.map(operationOf),
      builtin.skillsList,
      builtin.skillsGet,
    ],
    errors: REGISTRY,
    // a process runs one command: the server holds the keys
    idempotency: memoryIdempotencyStore(),
    guides: [guideOf(operations.map((operation) => operation.cli.join(" ")))],
  });
};
