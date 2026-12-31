import { Effect, Layer, Schema } from "effect";
import type { Context } from "effect";
import type { Call } from "./call.ts";
import {
  type AnyPortSpec,
  type FlatOperation,
  type OperationFailure,
  operationsOf,
} from "./port.ts";

/** What a product chose: the plugins it turned on and their options. Data only. Server, web and CLI all read it. */
export interface Setup<
  S extends Readonly<Record<string, object>> = Readonly<Record<string, object>>,
> {
  readonly plugins: S;
}

export const defineSetup = <const S extends Readonly<Record<string, object>>>(
  plugins: S,
): Setup<S> => ({
  plugins,
});

/** A published port as the edges see it: its spec and the tag its service is provided under. */
export interface PublishedPort<Provided = never> {
  readonly spec: AnyPortSpec;
  readonly tag: Context.Key<Provided, unknown>;
}

/**
 * Any plugin, for lists of them: what every `Plugin` is. No one `Plugin<Id, Provided, Needed>` can say it, since
 * `Provided` goes both ways (a port's tag gives it out, a `Layer` takes it in: `in ROut`). So each member is the widest
 * of its own: tags of anything, and a layer that provides nothing by name and may need any service (a service's
 * identifier is an object).
 */
export interface AnyPlugin {
  readonly id: string;
  readonly ports: ReadonlyArray<PublishedPort<unknown>>;
  readonly layer: Layer.Layer<never, never, object>;
}

/**
 * A domain module as the app takes it. `layer` builds the services of its published ports from the ports it needs
 * (`Needed`); an adapter or another plugin's published port is the only thing it may need.
 */
export interface Plugin<
  Id extends string = string,
  Provided = never,
  Needed extends object = never,
> extends AnyPlugin {
  readonly id: Id;
  readonly ports: ReadonlyArray<PublishedPort<Provided>>;
  readonly layer: Layer.Layer<Provided, never, Needed>;
}

type Ids<P extends ReadonlyArray<AnyPlugin>> = P[number]["id"];
type Missing<S extends Setup, P extends ReadonlyArray<AnyPlugin>> = Exclude<
  keyof S["plugins"] & string,
  Ids<P>
>;
type Extra<S extends Setup, P extends ReadonlyArray<AnyPlugin>> = Exclude<
  Ids<P>,
  keyof S["plugins"] & string
>;

/**
 * `unknown` when the setup and the plugins array name the same plugins; otherwise an object type no array has, whose
 * members say which plugin is missing from the array and which is not in the setup. Intersected with the array's own
 * type, so a disagreement does not compile.
 */
export type Agreement<S extends Setup, P extends ReadonlyArray<AnyPlugin>> = [
  Missing<S, P>,
  Extra<S, P>,
] extends [never, never]
  ? unknown
  : {
      readonly "the setup and the plugins array disagree": never;
      readonly "in the setup, not in plugins": Missing<S, P>;
      readonly "in plugins, not in the setup": Extra<S, P>;
    };

/** The app was put together wrong: a bug of its definition, thrown or died, never answered to a person. */
export class AppDefinitionError extends Schema.TaggedError<AppDefinitionError>()(
  "AppDefinitionError",
  { message: Schema.String },
) {}

export interface App<S extends Setup, P extends ReadonlyArray<AnyPlugin>> {
  readonly setup: S;
  readonly plugins: P;
  readonly profile: "T1";
  /** Every operation of every plugin's published ports, with the plugin's port tag. */
  readonly operations: ReadonlyArray<AppOperation<Layer.Success<P[number]["layer"]>>>;
  /** The services of every plugin's published ports. It needs what the plugins need. */
  readonly layer: Layer.Layer<
    Layer.Success<P[number]["layer"]>,
    Layer.Error<P[number]["layer"]>,
    Layer.Services<P[number]["layer"]>
  >;
}

export interface AppOperation<Provided = never> extends FlatOperation {
  readonly port: AnyPortSpec;
  readonly tag: Context.Key<Provided, unknown>;
}

/**
 * Puts the chosen plugins together. `plugins` must name exactly the plugins of `setup`: a plugin in one and not the
 * other does not compile. At run time it also refuses what a type cannot see: two plugins that declare the same
 * collection or the same root operation.
 */
export const defineApp = <
  const S extends Setup,
  const P extends readonly [AnyPlugin, ...Array<AnyPlugin>],
>(config: {
  readonly setup: S;
  readonly plugins: P & Agreement<S, P>;
  readonly profile: "T1";
}): App<S, P> => {
  const plugins: P = config.plugins;
  const seen = new Map<string, string>();
  const operations = plugins.flatMap((plugin) =>
    plugin.ports.flatMap((port) =>
      operationsOf(port.spec).map((operation): AppOperation<unknown> => {
        const owner = seen.get(operation.name);
        if (owner !== undefined)
          throw new AppDefinitionError({
            message: `operation ${operation.name} is declared by plugin ${owner} and by plugin ${plugin.id}: a name belongs to one plugin`,
          });
        seen.set(operation.name, plugin.id);
        return { ...operation, port: port.spec, tag: port.tag };
      }),
    ),
  );
  const layers = plugins.map((plugin) => plugin.layer);
  return {
    setup: config.setup,
    plugins,
    profile: config.profile,
    operations: appOperationsOf<S, P>(operations),
    layer: appLayerOf<S, P>(Layer.mergeAll(...nonEmpty(layers))),
  };
};

/**
 * The merged layer and the operations are built from `AnyPlugin`s, which name no provided service. The precise types
 * are those of the concrete plugins in `P`: `Layer.mergeAll` combines their layers the same way, and a plugin's ports
 * carry the tags of what its layer provides, so both have the types `App` states. Type predicates, not casts; the one
 * place the app's types are taken on trust.
 */
function isAppLayer<S extends Setup, P extends ReadonlyArray<AnyPlugin>>(
  _layer: AnyPlugin["layer"],
): _layer is App<S, P>["layer"] & AnyPlugin["layer"] {
  return true;
}

function appLayerOf<S extends Setup, P extends ReadonlyArray<AnyPlugin>>(
  layer: AnyPlugin["layer"],
): App<S, P>["layer"] {
  if (!isAppLayer<S, P>(layer)) throw new AppDefinitionError({ message: "unreachable" });
  return layer;
}

function isAppOperations<S extends Setup, P extends ReadonlyArray<AnyPlugin>>(
  _operations: ReadonlyArray<AppOperation<unknown>>,
): _operations is App<S, P>["operations"] {
  return true;
}

function appOperationsOf<S extends Setup, P extends ReadonlyArray<AnyPlugin>>(
  operations: ReadonlyArray<AppOperation<unknown>>,
): App<S, P>["operations"] {
  if (!isAppOperations<S, P>(operations)) throw new AppDefinitionError({ message: "unreachable" });
  return operations;
}

const nonEmpty = <A>(items: ReadonlyArray<A>): [A, ...Array<A>] => {
  const [first, ...rest] = items;
  if (first === undefined)
    throw new AppDefinitionError({ message: "an app has at least one plugin" });
  return [first, ...rest];
};

/**
 * Calls one operation of a published port by name: finds the service under the port's tag and its method. The types
 * of the method are the spec's (`PortService`), which the plugin's own layer is checked against; this is the dynamic
 * door the edges use for every operation, and the only place that is not typed per operation.
 */
export const invoke = <Provided>(
  operation: AppOperation<Provided>,
  call: Call,
  input: unknown,
): Effect.Effect<unknown, OperationFailure, Provided> =>
  Effect.gen(function* () {
    const service: unknown = yield* operation.tag;
    const method: unknown =
      typeof service === "object" && service !== null
        ? Reflect.get(service, operation.name)
        : undefined;
    if (typeof method !== "function")
      return yield* Effect.die(
        new AppDefinitionError({
          message: `the service of ${operation.port.name} has no method ${operation.name}`,
        }),
      );
    const result: unknown = Reflect.apply(method, service, [call, input]);
    if (!isEffectOf<Provided>(result))
      return yield* Effect.die(
        new AppDefinitionError({ message: `${operation.name} did not return an Effect` }),
      );
    return yield* result;
  });

/**
 * `Effect.isEffect` knows an Effect, not what it fails with or requires: the method belongs to a service of `Provided`,
 * and fails only with the tagged errors its spec declares (`PortService`).
 */
function isEffectOf<R>(value: unknown): value is Effect.Effect<unknown, OperationFailure, R> {
  return Effect.isEffect(value);
}
