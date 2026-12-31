/**
 * What the API answers, read off the contract: the `data` of an answer is the Encoded side (the JSON) of the output
 * Schema of the operation that serves the method and path. Types only; the server encodes with the same Schemas.
 */
import type { SPECS } from "@nabom/contract";
import type { Schema, Types } from "effect";

type Specs = typeof SPECS;

interface Route<Method extends string, Path extends string, Data> {
  readonly method: Method;
  readonly path: Path;
  readonly data: Data;
}

/** Mutable: a parsed answer is the test's own copy. */
type OutputOf<Op> = Op extends { readonly output: infer O extends Schema.Top }
  ? Types.DeepMutable<O["Encoded"]>
  : never;

/** The method of a verb that is not one of the five: a read with conditions is `QUERY`, a change is `POST`. */
type ActionMethod<Op> = Op extends {
  readonly effect: "read";
  readonly input: infer I extends Schema.Top;
}
  ? keyof I["Encoded"] extends never
    ? "GET"
    : "QUERY"
  : "POST";

/** `routesOf` (packages/contract/src/operations.ts) as a type, for one operation of a collection. */
type OperationRoute<
  Verb extends string,
  Op,
  Collection,
  Base extends string,
  Item extends string,
> = Verb extends "list"
  ? | Route<"GET", Base, OutputOf<Op>>
    | (Collection extends { readonly query: object } ? Route<"QUERY", Base, OutputOf<Op>> : never)
  : Verb extends "get"
    ? Route<"GET", Item, OutputOf<Op>>
    : Verb extends "create"
      ? Route<"POST", Base, OutputOf<Op>>
      : Verb extends "update"
        ? Route<"PATCH", Item, OutputOf<Op>>
        : Verb extends "delete"
          ? Route<"DELETE", Item, OutputOf<Op>>
          : Route<
              ActionMethod<Op>,
              `${Op extends { readonly on: "item" } ? Item : Base}/${Verb}`,
              OutputOf<Op>
            >;

type BaseOf<Name extends string, Collection> = Collection extends {
  readonly path: { readonly collection: infer B extends string };
}
  ? B
  : `/v1/${Name}`;

type ItemOf<Name extends string, Collection> = Collection extends {
  readonly path: { readonly item: infer I extends string };
}
  ? I
  : `${BaseOf<Name, Collection>}/{id}`;

type CollectionRoutes<Collections> = {
  [Name in keyof Collections & string]: Collections[Name] extends { readonly operations: infer Ops }
    ? {
        [Verb in keyof Ops & string]: OperationRoute<
          Verb,
          Ops[Verb],
          Collections[Name],
          BaseOf<Name, Collections[Name]>,
          ItemOf<Name, Collections[Name]>
        >;
      }[keyof Ops & string]
    : never;
}[keyof Collections & string];

type RootRoutes<Ops> = {
  [Verb in keyof Ops & string]: Route<
    Ops[Verb] extends { readonly effect: "read" } ? "GET" : "POST",
    `/v1/${Verb}`,
    OutputOf<Ops[Verb]>
  >;
}[keyof Ops & string];

type ContractRoute = {
  [Id in keyof Specs]:
    | CollectionRoutes<Specs[Id]["collections"]>
    | RootRoutes<Specs[Id]["operations"]>;
}[keyof Specs];

type Segments<Path extends string> = Path extends `${infer Head}/${infer Rest}`
  ? [Head, ...Segments<Rest>]
  : [Path];

/** Segment by segment: `{name}` of a route takes any segment, any other word only itself. */
type Fits<Path extends Array<string>, Template extends Array<string>> = Path extends [
  infer P,
  ...infer Ps extends Array<string>,
]
  ? Template extends [infer T, ...infer Ts extends Array<string>]
    ? T extends `{${string}}`
      ? Fits<Ps, Ts>
      : P extends T
        ? Fits<Ps, Ts>
        : false
    : false
  : Template extends []
    ? true
    : false;

type Served<Method extends string, Path extends Array<string>, R = ContractRoute> =
  R extends Route<Method, infer Template, infer Data>
    ? Fits<Path, Segments<Template>> extends true
      ? Data
      : never
    : never;

type WithoutSearch<Path extends string> = Path extends `${infer Before}?${string}` ? Before : Path;

/**
 * The `data` of a success of `method path`. The path is a template (`/v1/days/{id}`) or one with its values in it
 * (`` `/v1/days/${day}` ``). A route that is not an operation of the contract answers `unknown`.
 */
export type AnswerOf<Method extends string, Path extends string> = [
  Served<Method, Segments<WithoutSearch<Path>>>,
] extends [never]
  ? unknown
  : Served<Method, Segments<WithoutSearch<Path>>>;
