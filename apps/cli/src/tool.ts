import {
  CONTRACT_VERSION,
  defineCommand,
  defineTool,
  report,
  schemaDeclaration,
  schemaHandler,
  skillsDeclaration,
  skillsHandler,
  type Tool,
} from "@journeykit/atip";
import { contractOperations, specsOf } from "@nabom/contract";
import { Schema } from "effect";
import pkg from "../package.json" with { type: "json" };
import { commandOf } from "./commands.ts";
import { TOOL_NAME } from "./identity.ts";
import { GENERIC_ERRORS, REGISTRY, SkillNotFound, UnknownCommand, Usage } from "./failures.ts";

export const VERSION: string = pkg.version;
/** The most bytes `--input` takes. */
export const INPUT_MAX_BYTES = 65_536;

/** The setup the CLI folds: the plugins turned on decide the commands. */
export type CliSetup = Parameters<typeof specsOf>[0];

const SchemaAnswer = Schema.Record(Schema.String, Schema.Json);

const GuideAnswer = Schema.Struct({
  name: Schema.String,
  text: Schema.String,
  guides: Schema.Array(Schema.String),
  full: Schema.Boolean,
});

const schemaBuiltin = defineCommand(
  {
    ...schemaDeclaration({
      summary:
        "Describe nabom: the command tree, one command, the error codes or the warning codes",
      command: "Words of a command (`trial-item list`)",
      commandDefault: "the tree",
      schemas: "Answer the JSON Schemas of one command",
      errors: "List every error code",
      error: "Show one error code",
      warnings: "List every warning code",
      warning: "Show one warning code",
      examples: ["nabom schema trial-item list --json"],
    }),
    outputs: [report("SchemaView", CONTRACT_VERSION, SchemaAnswer)],
    errors: [UnknownCommand, Usage],
  },
  schemaHandler({ report: SchemaAnswer, usage: Usage, unknownCommand: UnknownCommand }),
);

const skillsBuiltin = defineCommand(
  {
    ...skillsDeclaration({
      summary: "Print a guide of nabom",
      name: "The guide to print",
      nameDefault: "nabom",
      full: "Include the command reference",
      examples: ["nabom skills show --json"],
    }),
    outputs: [
      {
        ...report("Guide", "1.0", GuideAnswer),
        kind: "artifact" as const,
        mediaType: "text/markdown",
      },
    ],
    errors: [SkillNotFound],
  },
  skillsHandler({ report: GuideAnswer, notFound: SkillNotFound }),
);

const guideOf = (commands: ReadonlyArray<string>) => ({
  name: TOOL_NAME,
  text: (full: boolean) =>
    [
      "# nabom",
      "",
      "The command line of nabom-log. It calls the service over HTTP: `NABOM_URL` names the server and `NABOM_TOKEN` is the token of your records (make one in the settings of the app).",
      "A write sends an idempotency key: give one with `--operation`, or nabom makes one and prints it. A command that cannot be undone is sent only with `--yes`.",
      "Run `nabom schema --json` to see every command; add `--json` to a command for one atip/1 envelope.",
      ...(full
        ? ["", "## Commands", "", ...commands.map((command) => `- \`nabom ${command}\``)]
        : []),
    ].join("\n"),
});

/**
 * nabom as an atip tool: a fold over the operations of the plugins in `setup` that are served on the CLI. A plugin that
 * is not in the setup has no command. Pure: nothing is read or called until a command runs.
 */
export const buildTool = (setup: CliSetup): Tool => {
  const operations = contractOperations(specsOf(setup)).filter((operation) =>
    operation.spec.surfaces.includes("cli"),
  );
  const commands = operations.map(commandOf);
  const collections = [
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
    groups: [
      ...collections.map((name) => ({
        name,
        summary: `${name}: ${operations
          .filter((operation) => operation.cli[0] === name)
          .map((operation) => operation.verb)
          .join(", ")}`,
      })),
      { name: "skills", summary: "Guides of nabom: show" },
    ],
    commands: [schemaBuiltin, ...commands, skillsBuiltin],
    errors: REGISTRY,
    warnings: [],
    guides: {
      list: [guideOf(operations.map((operation) => operation.cli.join(" ")))],
      default: TOOL_NAME,
    },
    profile: {
      genericErrors: GENERIC_ERRORS,
      inputMaxBytes: INPUT_MAX_BYTES,
      contract: {
        takesInput: (command) =>
          command.effect !== "read" || command.options.some((option) => option.name === "filter"),
      },
      pathShape: ["noun", "verb"],
    },
  });
};
