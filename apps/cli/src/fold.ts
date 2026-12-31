/**
 * An operation's input Schema folded into the arguments of a command: the one place that knows how a field becomes an
 * option, an operand or a piece of the JSON body. The fold reads each field's JSON Schema, so a field added to the
 * contract is an option of its command without a line here.
 *
 * - a field named in the route (`{id}`, `{seriesId}`, `{date}`) is an operand, in the order of the path; the first one
 *   is the item's `id` (atip reserves the word);
 * - a string, an integer, an enum is an option of that type; a boolean is a switch; an array is a repeatable option;
 *   anything else (an object, a union) is a JSON option;
 * - `today` is an option that defaults to today in the app's zone (a `delete` takes none and sends that day); `id` of a
 *   create and `newId` are made by nabom;
 * - a placement (a day, or someday) can be given as `--on DAY` or `--someday` besides its JSON.
 */
import { atMostOne, type Constraint, exactlyOne } from "@monotide/atip";
import { jsonArgument, reserved } from "@monotide/atip/effect";
import { type ContractOperation, isRecord } from "@nabom/contract";
import { Day } from "@nabom/domain";
import { Schema } from "effect";
import { DAY, UUID_V7 } from "./ids.ts";

/** The names of the fields that hold a day. */
const DAY_FIELDS: ReadonlyArray<string> = [
  "on",
  "from",
  "to",
  "start",
  "until",
  "reviewOn",
  "today",
  "date",
];

type Node = Readonly<Record<string, unknown>>;

const nodeOf = (schema: Schema.Top): Node => {
  const { schema: node } = Schema.toJsonSchemaDocument(schema);
  return isRecord(node) ? node : {};
};

const words = (name: string): string => name.replaceAll(/([A-Z])/g, " $1").toLowerCase();

const upper = (name: string): string => words(name).replaceAll(" ", "_").toUpperCase();

/**
 * An option is a bare noun (atip: no argument ends in `Id`): the field `emotionId` is `--emotion`, `newId` is `--new`.
 * `--plan-digest` is atip's own (the digest of a destructive command's preview), so the preview number of the app,
 * the field `planDigest`, is `--confirmation`; `parent` is atip's own too, so what a to-do hangs on is `--under`.
 */
const argumentName = (name: string): string =>
  name === "planDigest"
    ? "confirmation"
    : name === "parent"
      ? "under"
      : name.length > 2 && name.endsWith("Id")
        ? name.slice(0, -2)
        : name;

const bound = (node: Node, key: string): number | undefined => {
  const value = node[key];
  return typeof value === "number" && Math.abs(value) < Number.MAX_SAFE_INTEGER ? value : undefined;
};

const stringsOf = (value: unknown): ReadonlyArray<string> | undefined =>
  Array.isArray(value) && value.every((item): item is string => typeof item === "string")
    ? value
    : undefined;

/** Whether a node is a placement: a day, or someday (not any other union with a `kind`, such as a time). */
const isPlacement = (node: Node): boolean => {
  const { anyOf } = node;
  if (!Array.isArray(anyOf) || anyOf.length === 0) return false;
  const kinds = anyOf.flatMap((member) =>
    isRecord(member) && isRecord(member["properties"]) && isRecord(member["properties"]["kind"])
      ? (stringsOf(member["properties"]["kind"]["enum"]) ?? [])
      : [],
  );
  return kinds.length === anyOf.length && kinds.toSorted().join() === "date,someday";
};

/** `itm` of a schema that is `^itm_<uuidv7>$`: the prefix of the ids the field takes. */
const idPrefixOf = (schema: Schema.Top): string | undefined => {
  const [check] = schema.ast.checks ?? [];
  const meta = check?.annotations?.["representation"];
  if (!isRecord(meta) || !isRecord(meta["payload"])) return undefined;
  const source = meta["payload"]["source"];
  return typeof source === "string" ? /^\^([a-z]+)_\[0-9a-f\]\{8\}/.exec(source)?.[1] : undefined;
};

/** The schema of one value of a field, from its JSON Schema node; `undefined` when it is a JSON value. */
const valueSchema = (name: string, node: Node): Schema.Top | undefined => {
  const choices = stringsOf(node["enum"]);
  if (choices !== undefined) return Schema.Literals(choices);
  switch (node["type"]) {
    case "string": {
      const min = bound(node, "minLength");
      const max = bound(node, "maxLength");
      let schema = Schema.String;
      if (min !== undefined) schema = schema.check(Schema.isMinLength(min));
      if (max !== undefined) schema = schema.check(Schema.isMaxLength(max));
      if (DAY_FIELDS.includes(name)) schema = schema.check(Schema.isPattern(DAY));
      return schema;
    }
    case "integer": {
      const min = bound(node, "minimum");
      const max = bound(node, "maximum");
      let schema = Schema.Int;
      if (min !== undefined) schema = schema.check(Schema.isGreaterThanOrEqualTo(min));
      if (max !== undefined) schema = schema.check(Schema.isLessThanOrEqualTo(max));
      return schema;
    }
    case "array": {
      const items = isRecord(node["items"]) ? valueSchema(name, node["items"]) : undefined;
      return items === undefined ? undefined : Schema.Array(items);
    }
    default:
      return undefined;
  }
};

/** What an option is told by: its text in help. */
const helpOf = (name: string, node: Node, isJson: boolean): string => {
  if (name === "planDigest")
    return "The confirmation number of the file's preview in the app (not the digest of --commit)";
  if (name === "parent") return "What it hangs on, as JSON";
  if (DAY_FIELDS.includes(name)) return `The ${words(name)}: a day, YYYY-MM-DD`;
  const choices = stringsOf(node["enum"]);
  if (choices !== undefined) return `The ${words(name)}: ${choices.join(", ")}`;
  return isJson ? `The ${words(name)}, as JSON` : `The ${words(name)}`;
};

const sampleDay = "2026-11-30";
const sampleId = (prefix: string): string => `${prefix}_01930000-0000-7000-8000-000000000000`;

/** A value of a JSON Schema node, for an example: the first of an enum, a small number, a short text. */
const sampleOf = (name: string, node: Node): Schema.Json => {
  const choices = stringsOf(node["enum"]);
  if (choices !== undefined) return choices[0] ?? "example";
  if (Array.isArray(node["anyOf"])) {
    const [first] = node["anyOf"];
    return isRecord(first) ? sampleOf(name, first) : "example";
  }
  switch (node["type"]) {
    case "string":
      return DAY_FIELDS.includes(name) ? sampleDay : "example";
    case "integer":
      return bound(node, "minimum") ?? 1;
    case "boolean":
      return true;
    case "array":
      return [isRecord(node["items"]) ? sampleOf(name, node["items"]) : "example"];
    case "object": {
      const properties = isRecord(node["properties"]) ? node["properties"] : {};
      return Object.fromEntries(
        Object.entries(properties).map(([key, value]) => [
          key,
          isRecord(value) ? sampleOf(key, value) : "example",
        ]),
      );
    }
    default:
      return "example";
  }
};

/** What the handler gets to make the request body: what nabom made for the command. */
export interface Made {
  /** The key of the command, or a fresh seed when the operation takes none: the ids nabom makes come from it. */
  readonly seed: string;
  readonly today: string | undefined;
}

/** A command's input, folded. */
export interface Folded {
  readonly fields: Record<string, Schema.Top>;
  readonly constraints: ReadonlyArray<Constraint>;
  /** Whether the item's `id` is a day. */
  readonly dayId: boolean;
  /** Whether the body holds today, which the command makes when it is not given. */
  readonly takesToday: boolean;
  /** The names of the operands, in the order of the path. */
  readonly operands: ReadonlyArray<string>;
  /** The path of the route with the operands put in, and the body of the request: the fields the path does not take. */
  readonly request: (
    input: Readonly<Record<string, unknown>>,
    made: Made,
  ) => { readonly path: string; readonly body: Record<string, unknown> };
  /** An input document that fills the command's required arguments. */
  readonly example: Readonly<Record<string, Schema.Json>>;
}

const isFields = (value: unknown): value is Readonly<Record<string, Schema.Top>> =>
  isRecord(value) && Object.values(value).every(Schema.isSchema);

/** The input of `operation` as the arguments of the command of `route`. */
export const foldInput = (operation: ContractOperation, routePath: string): Folded => {
  const { input } = operation.spec;
  const declared: Readonly<Record<string, Schema.Top>> =
    "fields" in input && isFields(input.fields) ? input.fields : {};
  const params = [...routePath.matchAll(/\{(\w+)\}/g)].flatMap((match) => match[1] ?? []);
  const operands = params.map((name, at) => (at === 0 ? "id" : argumentName(name)));
  const fields: Record<string, Schema.Top> = {};
  const constraints: Array<Constraint> = [];
  const example: Record<string, Schema.Json> = {};
  const madeIds: Array<{ readonly name: string; readonly prefix: string }> = [];
  const placements: Array<string> = [];
  const prefixOf = (name: string): string | undefined =>
    idPrefixOf(declared[name] ?? Schema.String) ??
    (name === "id" && operation.collectionSpec !== undefined
      ? idPrefixOf(operation.collectionSpec.id)
      : undefined);
  const idPrefix = (name: string): string => {
    const prefix = prefixOf(name);
    if (prefix === undefined) throw new Error(`${operation.name}: ${name} has no id prefix`);
    return prefix;
  };
  let dayId = false;
  for (const [at, name] of params.entries()) {
    const schema = declared[name];
    if (schema === undefined)
      throw new Error(`${operation.name}: the route names ${name}, which is no field`);
    const isDay = DAY_FIELDS.includes(name) || schema === Day;
    const prefix = prefixOf(name);
    const sample = isDay
      ? sampleDay
      : prefix === undefined
        ? sampleOf(name, nodeOf(schema))
        : sampleId(prefix);
    if (at === 0) {
      dayId = isDay;
      fields["id"] = reserved.id;
      example["id"] = sample;
      continue;
    }
    const key = argumentName(name);
    fields[key] = (isDay ? Schema.String.check(Schema.isPattern(DAY)) : Schema.String).annotate({
      description: isDay ? `The ${words(name)}: a day, YYYY-MM-DD` : `The ${words(name)}`,
      cli: { position: at, valueName: isDay ? "DAY" : upper(name) },
    });
    example[key] = sample;
  }
  const takesToday = "today" in declared;
  for (const [name, schema] of Object.entries(declared)) {
    if (params.includes(name)) continue;
    const node = nodeOf(schema);
    const optional = schema.ast.context?.isOptional === true;
    const key = argumentName(name);
    if (name === "today") {
      // atip holds a `delete` to the item's id: the day it is made on is nabom's to work out
      if (operation.cli[1] === "delete") continue;
      fields[key] = Schema.optionalKey(
        Schema.String.check(Schema.isPattern(DAY)).annotate({
          description: "Today, YYYY-MM-DD: the day the command is made on",
          defaultNote: "the day it is in Asia/Seoul, a day beginning at six in the morning",
          cli: { valueName: "DAY" },
        }),
      );
      continue;
    }
    if (name === "id" || name === "newId") {
      const prefix = idPrefix(name);
      madeIds.push({ name, prefix });
      fields[key] = Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(new RegExp(`^${prefix}_${UUID_V7.source.slice(1)}`, "u")),
        ).annotate({
          description: `The ${words(name)}`,
          defaultNote: `made by nabom from the idempotency key (${prefix}_<UUIDv7>)`,
          cli: { valueName: "ID" },
        }),
      );
      continue;
    }
    if (isPlacement(node)) {
      placements.push(name);
      fields[key] = Schema.optionalKey(
        jsonArgument().annotate({
          description: `The ${words(name)} as JSON: {"kind":"date","on":"YYYY-MM-DD"} or {"kind":"someday"}`,
          cli: { valueName: "JSON" },
        }),
      );
      constraints.push(
        optional ? atMostOne(key, "on", "someday") : exactlyOne(key, "on", "someday"),
      );
      example["on"] = sampleDay;
      continue;
    }
    if (node["type"] === "boolean") {
      fields[key] = Schema.optionalKey(
        Schema.Boolean.annotate({ description: helpOf(name, node, false) }),
      );
      continue;
    }
    const value = valueSchema(name, node);
    const base = (value ?? jsonArgument()).annotate({
      description: helpOf(name, node, value === undefined),
      cli: { valueName: value === undefined ? "JSON" : upper(key) },
    });
    fields[key] = optional ? Schema.optionalKey(base) : base;
    if (!optional) example[key] = sampleOf(name, node);
  }
  if (placements.length > 0) {
    if ("on" in fields || "someday" in fields)
      throw new Error(`${operation.name}: a placement's --on or --someday is a field already`);
    fields["on"] = Schema.optionalKey(
      Schema.String.check(Schema.isPattern(DAY)).annotate({
        description: "Put it on this day, YYYY-MM-DD: instead of the placement's JSON",
        cli: { valueName: "DAY" },
      }),
    );
    fields["someday"] = Schema.optionalKey(
      Schema.Boolean.annotate({
        description: "Put it on the someday list: instead of the placement's JSON",
      }),
    );
  }
  return {
    fields,
    constraints,
    dayId,
    takesToday,
    operands,
    example,
    request: (given, made) => {
      const path = routePath.replaceAll(/\{(\w+)\}/g, (_, name: string) =>
        encodeURIComponent(String(given[operands[params.indexOf(name)] ?? name])),
      );
      const body: Record<string, unknown> = {};
      for (const name of Object.keys(declared)) {
        if (params.includes(name) || name === "today") continue;
        const value = given[argumentName(name)];
        const madeId = madeIds.find((id) => id.name === name);
        if (madeId !== undefined) body[name] = value ?? `${madeId.prefix}_${made.seed}`;
        else if (placements.includes(name)) {
          if (value !== undefined) body[name] = value;
          else if (typeof given["on"] === "string") body[name] = { kind: "date", on: given["on"] };
          else if (given["someday"] === true) body[name] = { kind: "someday" };
        } else if (value !== undefined && value !== false) body[name] = value;
      }
      if (made.today !== undefined) body["today"] = made.today;
      return { path, body };
    },
  };
};
