import type { AppOperation } from "@nabom/kernel";
import { Option, Schema } from "effect";

/** The tool of a plugin: its name is the plugin's, the operations it takes are the ones the contract serves to MCP. */
export interface Tool<R> {
  readonly name: string;
  readonly description: string;
  readonly operations: ReadonlyMap<string, AppOperation<R>>;
}

const pluginOf = (operation: AppOperation<unknown>): string =>
  operation.port.name.slice(0, operation.port.name.indexOf("/"));

/** The parts of a JSON Schema this reads: what a member is called, whether it is required and what kind it is. */
const Node = Schema.Struct({
  type: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
  enum: Schema.optionalKey(Schema.Array(Schema.Unknown)),
  items: Schema.optionalKey(Schema.Unknown),
  properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  required: Schema.optionalKey(Schema.Array(Schema.String)),
});
const readNode = Schema.decodeUnknownOption(Node);

const kindOf = (value: unknown): string => {
  const node = readNode(value);
  if (Option.isNone(node)) return "any";
  const { type, enum: choices, items } = node.value;
  if (choices !== undefined) return choices.map((choice) => String(choice)).join("|");
  if (typeof type === "string") return type === "array" ? `${kindOf(items)}[]` : type;
  return type === undefined ? "any" : type.join("|");
};

/** `{id: string, title: string, note?: string}`: the members of an input, which is what a model needs to call it. */
const shapeOf = (operation: AppOperation<unknown>): string => {
  const node = readNode(Schema.toJsonSchemaDocument(operation.spec.input).schema);
  if (Option.isNone(node) || node.value.properties === undefined) return "{}";
  const required = new Set(node.value.required ?? []);
  const members = Object.entries(node.value.properties).map(
    ([name, member]) => `${name}${required.has(name) ? "" : "?"}: ${kindOf(member)}`,
  );
  return `{${members.join(", ")}}`;
};

const lineOf = (operation: AppOperation<unknown>): string => {
  const { spec } = operation;
  const needs = [
    ...(spec.key === "required" ? ["operation (a UUIDv7 made for each write)"] : []),
    ...(spec.effect === "destructive" ? ["confirm: true"] : []),
  ];
  const query = operation.collectionSpec?.query;
  const asks =
    spec.input === undefined || query === undefined || operation.verb !== "list"
      ? ""
      : ` where fields: ${Object.entries(query.where)
          .map(([field, rule]) => `${field} (${rule.operators.join(" ")})`)
          .join(", ")}; sort: ${query.sort.join(", ")}; at most ${query.maxLimit} items a page.`;
  return `- ${operation.name} [${spec.effect}]: ${spec.summary}. args ${shapeOf(operation)}${
    needs.length === 0 ? "" : `, with ${needs.join(" and ")}`
  }.${asks}`;
};

/** One tool for each plugin that has operations on MCP; a plugin that is off has none. */
export const toolsOf = <R>(operations: ReadonlyArray<AppOperation<R>>): ReadonlyArray<Tool<R>> => {
  const served = operations.filter((operation) => operation.spec.surfaces.includes("mcp"));
  const plugins = [...new Set(served.map(pluginOf))];
  return plugins.map((name) => {
    const own = served.filter((operation) => pluginOf(operation) === name);
    return {
      name,
      description: [
        `The ${name} plugin of nabom-log: call one operation with {op, args}. The answer is the HTTP document of that operation.`,
        "Operations:",
        ...own.map(lineOf),
      ].join("\n"),
      operations: new Map(own.map((operation) => [operation.name, operation])),
    };
  });
};
