import { Schema } from "effect";
import type { Effect } from "effect";
import type { Call } from "./call.ts";
import { Page, type PageSchema } from "./page.ts";

/** The Schema of an operation's input or output: it needs no service to decode or encode, so every surface can run it. */
export type OperationSchema = Schema.Codec<unknown, unknown>;

export type OperationEffect = "read" | "write" | "destructive";
export type Audience = "anyone" | "member" | "operator";
export type Surface = "http" | "cli" | "mcp";
export type SchemaVersion = `${number}.${number}`;

/** What an operation fails with: a tagged error. Which ones a method may is its spec's `errors`. */
export interface OperationFailure {
  readonly _tag: string;
}

/** A class of tagged error a method may fail with. The failure registry maps each to one code. */
export type FailureClass = abstract new (...args: ReadonlyArray<never>) => OperationFailure;

export type QueryOperator =
  | "$eq"
  | "$ne"
  | "$lt"
  | "$lte"
  | "$gt"
  | "$gte"
  | "$in"
  | "$nin"
  | "$exists"
  | "$contains"
  | "$startsWith";

export type QueryFieldType = "string" | "date" | "int" | "boolean";

/**
 * What a collection lets a `list` read ask for. A field or operator that is not here is refused with `QUERY_INVALID`
 * and never ignored: ignoring it would widen the result.
 */
export interface QueryRegistry {
  readonly where: Readonly<
    Record<
      string,
      { readonly type: QueryFieldType; readonly operators: ReadonlyArray<QueryOperator> }
    >
  >;
  readonly sort: ReadonlyArray<string>;
  /** The relations a read may ask to expand. */
  readonly include: ReadonlyArray<string>;
  readonly maxLimit: number;
  /** Fields that follow the id in the order when the id alone is not unique (a rest period has a row for each routine). */
  readonly thenBy?: ReadonlyArray<string>;
}

/** One operation as its author writes it. `list` and `get` need no `input` or `output`: the collection gives them. */
export interface OperationInput {
  readonly effect: OperationEffect;
  /** For an action: on one item (`/v1/{collection}/{id}/{verb}`) or on the collection. Default: the collection. */
  readonly on?: "item" | "collection";
  readonly summary: string;
  readonly input?: OperationSchema;
  readonly output?: OperationSchema;
  readonly schemaVersion: SchemaVersion;
  readonly errors: ReadonlyArray<FailureClass>;
  readonly idempotency: "none" | "replay-safe";
  readonly key: "none" | "required";
  readonly completion: "now" | "pending";
  readonly audience: ReadonlyArray<Audience>;
  readonly surfaces: ReadonlyArray<Surface>;
  readonly examples: ReadonlyArray<string>;
}

export interface CollectionInput {
  readonly id: OperationSchema;
  readonly item: OperationSchema;
  readonly query?: QueryRegistry;
  /**
   * Where the collection lives when it is not `/v1/{collection}`: a collection under another (the occurrences of a
   * repeat). `collection` is the path of the collection, `item` the path of one item; `{name}` is a path parameter.
   */
  readonly path?: { readonly collection: string; readonly item: string };
  readonly operations: Readonly<Record<string, OperationInput>>;
}

/** What `definePort` takes: a port's collections, and operations that have no collection (`GET /v1/status`). */
export interface PortInput {
  readonly version: number;
  readonly stability: "alpha" | "beta" | "stable";
  readonly suite: string;
  readonly collections?: Readonly<Record<string, CollectionInput>>;
  readonly operations?: Readonly<Record<string, OperationInput>>;
}

/** The input of a `list`: the query object `{ where, sort, include }` and the paging of the URL. */
export const ListInput = Schema.Struct({
  where: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  sort: Schema.optionalKey(Schema.Array(Schema.Unknown)),
  include: Schema.optionalKey(Schema.Array(Schema.String)),
  limit: Schema.optionalKey(Schema.Int),
  cursor: Schema.optionalKey(Schema.String),
});

/** The input of a `get`: the id of the item. */
export const GetInput = Schema.Struct({ id: Schema.String });

export const EmptyInput = Schema.Struct({});

type ListOutput<Item extends Schema.Top> = PageSchema<Item>;

type Normalized<Verb extends string, Op, Item extends Schema.Top> = Verb extends "list"
  ? Omit<Op, "input" | "output"> & {
      readonly input: typeof ListInput;
      readonly output: ListOutput<Item>;
    }
  : Verb extends "get"
    ? Omit<Op, "input" | "output"> & {
        readonly input: typeof GetInput;
        readonly output: Op extends { readonly output: infer O extends OperationSchema } ? O : Item;
      }
    : Omit<Op, "input" | "output"> & {
        readonly input: Op extends { readonly input: infer I extends OperationSchema }
          ? I
          : typeof EmptyInput;
        readonly output: Op extends { readonly output: infer O extends OperationSchema }
          ? O
          : typeof EmptyInput;
      };

type NormalizedCollections<C> = {
  readonly [K in keyof C]: C[K] extends {
    readonly item: infer Item extends Schema.Top;
    readonly operations: infer Ops;
  }
    ? Omit<C[K], "operations"> & {
        readonly operations: {
          readonly [V in keyof Ops & string]: Normalized<V, Ops[V], Item>;
        };
      }
    : never;
};

type NormalizedRoot<O> = {
  readonly [V in keyof O & string]: Normalized<V, O[V], typeof EmptyInput>;
};

/** A port's spec: data, not an Effect service. The tag that serves it lives in the application layer. */
export type PortSpec<Name extends string = string, P extends PortInput = PortInput> = {
  readonly name: Name;
  readonly version: P["version"];
  readonly stability: P["stability"];
  readonly suite: P["suite"];
  readonly collections: NormalizedCollections<
    P extends { readonly collections: infer C } ? C : Record<never, never>
  >;
  readonly operations: NormalizedRoot<
    P extends { readonly operations: infer O } ? O : Record<never, never>
  >;
};

/** Any port spec, for lists of them. */
export interface AnyPortSpec {
  readonly name: string;
  readonly version: number;
  readonly stability: "alpha" | "beta" | "stable";
  readonly suite: string;
  readonly collections: Readonly<Record<string, NormalizedCollection>>;
  readonly operations: Readonly<Record<string, NormalizedOperation>>;
}

export interface NormalizedOperation extends Omit<OperationInput, "input" | "output"> {
  readonly input: OperationSchema;
  readonly output: OperationSchema;
}

export interface NormalizedCollection extends Omit<CollectionInput, "operations"> {
  readonly operations: Readonly<Record<string, NormalizedOperation>>;
}

const normalizeOperation = (
  verb: string,
  operation: OperationInput,
  collection: CollectionInput | undefined,
): NormalizedOperation => {
  const { input, output, ...rest } = operation;
  if (collection !== undefined && verb === "list")
    return { ...rest, input: ListInput, output: Page(collection.item) };
  if (collection !== undefined && verb === "get")
    return { ...rest, input: GetInput, output: output ?? collection.item };
  return { ...rest, input: input ?? EmptyInput, output: output ?? EmptyInput };
};

/**
 * Declares a published port: its collections and their operations, once. Every surface (HTTP, CLI, MCP, the web, the
 * generated documents) is a fold over this value. `list` and `get` take their input and output from the collection.
 * An operation that is not implemented is not declared.
 */
export const definePort = <const Name extends string, const P extends PortInput>(
  name: Name,
  input: P,
): PortSpec<Name, P> => {
  const collections = Object.fromEntries(
    Object.entries(input.collections ?? {}).map(([key, collection]) => [
      key,
      {
        ...collection,
        operations: Object.fromEntries(
          Object.entries(collection.operations).map(([verb, operation]) => [
            verb,
            normalizeOperation(verb, operation, collection),
          ]),
        ),
      },
    ]),
  );
  const operations = Object.fromEntries(
    Object.entries(input.operations ?? {}).map(([verb, operation]) => [
      verb,
      normalizeOperation(verb, operation, undefined),
    ]),
  );
  const built: AnyPortSpec = {
    name,
    version: input.version,
    stability: input.stability,
    suite: input.suite,
    collections,
    operations,
  };
  return specOf<Name, P>(built);
};

/**
 * The one place the declared type of a spec is taken on trust: `built` was made from the same `input` the type
 * `PortSpec<Name, P>` describes, by `normalizeOperation`, which the type mirrors. A type predicate, not a cast.
 */
function isSpecOf<Name extends string, P extends PortInput>(
  _value: AnyPortSpec,
): _value is PortSpec<Name, P> & AnyPortSpec {
  return true;
}

function specOf<Name extends string, P extends PortInput>(built: AnyPortSpec): PortSpec<Name, P> {
  if (!isSpecOf<Name, P>(built)) throw new Error("unreachable");
  return built;
}

/** One operation of a port with the names a surface needs. `name` is `{collection}.{verb}`, or the verb of a root one. */
export interface FlatOperation {
  readonly name: string;
  readonly verb: string;
  readonly collection: string | undefined;
  readonly spec: NormalizedOperation;
  readonly collectionSpec: NormalizedCollection | undefined;
}

/** Every operation of a port, collections first, in the order they are declared. */
export const operationsOf = (port: AnyPortSpec): ReadonlyArray<FlatOperation> => [
  ...Object.entries(port.collections).flatMap(([collection, collectionSpec]) =>
    Object.entries(collectionSpec.operations).map(([verb, spec]) => ({
      name: `${collection}.${verb}`,
      verb,
      collection,
      spec,
      collectionSpec,
    })),
  ),
  ...Object.entries(port.operations).map(([verb, spec]) => ({
    name: verb,
    verb,
    collection: undefined,
    spec,
    collectionSpec: undefined,
  })),
];

type OperationNames<S extends AnyPortSpec> =
  | {
      [
        C in keyof S["collections"] & string
      ]: `${C}.${keyof S["collections"][C]["operations"] & string}`;
    }[keyof S["collections"] & string]
  | (keyof S["operations"] & string);

type OperationOf<S extends AnyPortSpec, K extends string> = K extends `${infer C}.${infer V}`
  ? S["collections"][C]["operations"][V]
  : S["operations"][K];

type FailuresOf<Op extends NormalizedOperation> = Op["errors"][number] extends abstract new (
  ...args: ReadonlyArray<never>
) => infer I
  ? I
  : never;

/**
 * The Effect service a port's spec asks for: one method for each operation, keyed by the operation's name, the first
 * argument always the `Call`. The method's types are the spec's, so an implementation that disagrees does not compile.
 */
export type PortService<S extends AnyPortSpec> = {
  readonly [K in OperationNames<S>]: (
    call: Call,
    input: OperationOf<S, K>["input"]["Type"],
  ) => Effect.Effect<OperationOf<S, K>["output"]["Type"], FailuresOf<OperationOf<S, K>>>;
};
