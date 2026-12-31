import { type AnyPortSpec, EmptyInput, type FlatOperation, operationsOf } from "@nabom/kernel";

export type HttpMethod = "GET" | "QUERY" | "POST" | "PATCH" | "DELETE";

/** One HTTP route of an operation. `{id}` is the item's id. */
export interface HttpRoute {
  readonly method: HttpMethod;
  readonly path: string;
}

/** An operation with where it is served. Every surface is a fold over a list of these. */
export interface ContractOperation extends FlatOperation {
  readonly port: AnyPortSpec;
  /** The plugin that owns the port: the first part of its name. */
  readonly plugin: string;
  readonly routes: ReadonlyArray<HttpRoute>;
  /** The words after the tool's name: `["trial-item", "list"]`; a collection is a singular noun there. */
  readonly cli: ReadonlyArray<string>;
}

const V1 = "/v1";

/**
 * HTTP from the name and the effect, never chosen per route. Reads are `GET` and `QUERY`, changes are `POST`, `PATCH`
 * and `DELETE`; a path has no colon, the plugin's name is not in it, and a verb is the last segment.
 */
export const routesOf = (operation: FlatOperation): ReadonlyArray<HttpRoute> => {
  const { verb, collection, spec, collectionSpec } = operation;
  if (collection === undefined)
    return [{ method: spec.effect === "read" ? "GET" : "POST", path: `${V1}/${verb}` }];
  const base = collectionSpec?.path?.collection ?? `${V1}/${collection}`;
  const item = collectionSpec?.path?.item ?? `${base}/{id}`;
  switch (verb) {
    case "list":
      return [
        { method: "GET", path: base },
        ...(collectionSpec?.query === undefined ? [] : [{ method: "QUERY" as const, path: base }]),
      ];
    case "get":
      return [{ method: "GET", path: item }];
    case "create":
      return [{ method: "POST", path: base }];
    case "update":
      return [{ method: "PATCH", path: item }];
    case "delete":
      return [{ method: "DELETE", path: item }];
    default: {
      const at = `${spec.on === "item" ? item : base}/${verb}`;
      if (spec.effect !== "read") return [{ method: "POST", path: at }];
      return [{ method: spec.input === EmptyInput ? "GET" : "QUERY", path: at }];
    }
  }
};

/** Nouns whose plural is the singular (`plan-series`); every other collection is its singular with an `s`. */
const SAME_IN_PLURAL = ["series"];

const singular = (noun: string): string =>
  SAME_IN_PLURAL.some((same) => noun.endsWith(same)) || !noun.endsWith("s")
    ? noun
    : noun.slice(0, -1);

/** The verb a command is told by, where atip/2 holds the operation's own verb to a shape the operation does not have. */
const COMMAND_VERBS: Readonly<Record<string, string>> = {
  // a `delete` takes an id alone, and this one takes a scope and a day
  "plan-series.delete": "stop",
  // a `create` answers one item with its id, and this one answers the periods of the routines it names
  "rest-periods.create": "add",
};

const wordsOf = (operation: FlatOperation): ReadonlyArray<string> =>
  operation.collection === undefined
    ? [operation.verb]
    : [singular(operation.collection), COMMAND_VERBS[operation.name] ?? operation.verb];

/** Every operation of the given ports, with its routes and its command words. */
export const contractOperations = (
  ports: ReadonlyArray<AnyPortSpec>,
): ReadonlyArray<ContractOperation> =>
  ports.flatMap((port) =>
    operationsOf(port).map((operation) => ({
      ...operation,
      port,
      plugin: port.name.split("/")[0] ?? port.name,
      routes: routesOf(operation),
      cli: wordsOf(operation),
    })),
  );
