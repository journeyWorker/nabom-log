/**
 * Rules about how Effect code is written: port methods, casts, tagged errors, swallowed failures.
 * docs/agents/architecture-backend.md 2 and 4 list them with their ids.
 */
import {
  isPortImplementation,
  isShipped,
  isToolSource,
  marked,
  violationAt,
  type ArchRule,
} from "./rule.ts";
import {
  calleeName,
  child,
  children,
  lineOf,
  name,
  walk,
  type AstNode,
  type SourceFile,
} from "./source.ts";

const isFunction = (node: AstNode | undefined): boolean =>
  node?.type === "ArrowFunctionExpression" || node?.type === "FunctionExpression";

/** `Effect.fn("name")(function* () {})` and `Effect.fn(function* () {})`. */
const isEffectFn = (node: AstNode | undefined): boolean =>
  node?.type === "CallExpression" &&
  (calleeName(node) === "Effect.fn" || calleeName(child(node, "callee")) === "Effect.fn");

/** The type name of an annotation: `XShape`, or `XShape["method"]` (the shape it indexes). */
const annotatedShape = (type: AstNode | undefined): string | undefined => {
  if (type?.type === "TSTypeAnnotation") return annotatedShape(child(type, "typeAnnotation"));
  if (type?.type === "TSTypeReference") return name(child(type, "typeName"));
  if (type?.type === "TSIndexedAccessType") return annotatedShape(child(type, "objectType"));
  return undefined;
};

const isShape = (type: string | undefined): boolean => type?.endsWith("Shape") ?? false;

/** The object literals that hold a port implementation's methods in this file. */
const portLiterals = (file: SourceFile): ReadonlyArray<AstNode> =>
  [...walk(file.program)].flatMap((node) => {
    if (node.type === "CallExpression") {
      const callee = child(node, "callee");
      const [first, second] = children(node, "arguments");
      if (
        callee?.type === "MemberExpression" &&
        name(child(callee, "property")) === "of" &&
        /^[A-Z]/.test(name(child(callee, "object")) ?? "") &&
        first?.type === "ObjectExpression"
      )
        return [first];
      if (calleeName(node) === "Layer.succeed" && second?.type === "ObjectExpression")
        return [second];
      return [];
    }
    if (isFunction(node) || node.type === "FunctionDeclaration") {
      if (!isShape(annotatedShape(child(node, "returnType")))) return [];
      const body = child(node, "body");
      if (body?.type === "ObjectExpression") return [body];
      if (body === undefined) return [];
      return [...walk(body)]
        .filter((inner) => inner.type === "ReturnStatement")
        .flatMap((inner) => {
          const argument = child(inner, "argument");
          return argument?.type === "ObjectExpression" ? [argument] : [];
        });
    }
    return [];
  });

/** A port's methods are `Effect.fn("Impl.method")(...)` so every call is a span with a name; a bare arrow is not. */
export const effectFnPortMethods: ArchRule = {
  id: "effect-fn-port-methods",
  run: (sources) =>
    sources
      .filter((file) => isPortImplementation(file.path))
      .flatMap((file) => {
        const locals = new Map(
          [...walk(file.program)].flatMap((node): Array<[string, AstNode]> => {
            if (node.type !== "VariableDeclarator") return [];
            const id = name(child(node, "id"));
            const init = child(node, "init");
            return id === undefined || init === undefined ? [] : [[id, init]];
          }),
        );
        const bare = (value: AstNode | undefined): boolean =>
          isFunction(value) ||
          (value?.type === "Identifier" && isFunction(locals.get(name(value) ?? "")));
        const fromLiterals = portLiterals(file).flatMap((literal) =>
          children(literal, "properties")
            .filter(
              (property) =>
                property.type === "Property" &&
                (Reflect.get(property, "method") === true || bare(child(property, "value"))),
            )
            .map((property) =>
              violationAt(
                "effect-fn-port-methods",
                file,
                property,
                `port method ${name(child(property, "key")) ?? "(computed)"} is a bare function: Effect.fn("Impl.method")(function* (...) { ... })`,
              ),
            ),
        );
        const fromAnnotations = [...walk(file.program)].flatMap((node) => {
          if (node.type !== "VariableDeclarator") return [];
          const id = child(node, "id");
          if (!isShape(annotatedShape(child(id ?? node, "typeAnnotation")))) return [];
          const init = child(node, "init");
          return isFunction(init) && !isEffectFn(init)
            ? [
                violationAt(
                  "effect-fn-port-methods",
                  file,
                  node,
                  `port method ${name(id) ?? "(pattern)"} is a bare function: Effect.fn("Impl.method")(function* (...) { ... })`,
                ),
              ]
            : [];
        });
        return [...fromLiterals, ...fromAnnotations];
      }),
};

const UNTYPED_CALLS = ["Object.keys", "Object.values", "Object.entries", "JSON.parse"];

const castMessage = (node: AstNode): string | undefined => {
  if (node.type === "TSNonNullExpression")
    return "non-null assertion `!`: handle the missing case (Option, a guard) instead";
  if (node.type !== "TSAsExpression" && node.type !== "TSTypeAssertion") return undefined;
  const type = child(node, "typeAnnotation")?.type;
  if (type === "TSAnyKeyword" || type === "TSUnknownKeyword")
    return "cast through any/unknown: type the value (Schema, satisfies, a guard) instead";
  const called = calleeName(child(node, "expression"));
  return called !== undefined && UNTYPED_CALLS.includes(called)
    ? `cast of ${called}(...): decode it with Schema or type the source instead`
    : undefined;
};

/** A cast says the compiler is wrong; the only casts the repo accepts are the ones that cannot lie. */
export const noUncheckedCasts: ArchRule = {
  id: "no-unchecked-casts",
  run: (sources) =>
    sources
      .filter((file) => isShipped(file.path) || isToolSource(file.path))
      .flatMap((file) =>
        [...walk(file.program)].flatMap((node) => {
          const message = castMessage(node);
          return message === undefined
            ? []
            : [violationAt("no-unchecked-casts", file, node, message)];
        }),
      ),
};

/** `class X extends Schema.TaggedError<X>()("Tag", ...)`: the tag, when it is a string literal, and the class. */
const taggedErrors = (file: SourceFile) =>
  [...walk(file.program)].flatMap((node) => {
    if (node.type !== "ClassDeclaration" && node.type !== "ClassExpression") return [];
    const outer = child(node, "superClass");
    if (
      outer?.type !== "CallExpression" ||
      calleeName(child(outer, "callee")) !== "Schema.TaggedError"
    )
      return [];
    const first = children(outer, "arguments")[0];
    const tag = first?.type === "Literal" ? Reflect.get(first, "value") : undefined;
    return [
      {
        className: name(child(node, "id")),
        tag: typeof tag === "string" ? tag : undefined,
        node,
      },
    ];
  });

/** Failures cross the wire by `_tag`: it is the class name, and no two classes share one. */
export const taggedErrorTags: ArchRule = {
  id: "tagged-error-tags",
  run: (sources) => {
    const all = sources
      .filter((file) => isShipped(file.path))
      .flatMap((file) => taggedErrors(file).map((error) => ({ ...error, file })));
    return all.flatMap((error) => {
      const at = (message: string) =>
        violationAt("tagged-error-tags", error.file, error.node, message);
      if (error.tag === undefined)
        return [at("the tag of a Schema.TaggedError is a string literal")];
      if (error.className !== error.tag)
        return [
          at(
            `tag "${error.tag}" differs from its class ${error.className ?? "(anonymous)"}: name the class after the tag`,
          ),
        ];
      const first = all.find((other) => other.tag === error.tag);
      return first !== undefined && first !== error
        ? [
            at(
              `tag "${error.tag}" is already declared at ${first.file.path}:${lineOf(first.file.text, first.node.start)}: tags are unique`,
            ),
          ]
        : [];
    });
  },
};

const SWALLOWS = [
  "Effect.catch",
  "Effect.catchCause",
  "Effect.catchDefect",
  "Effect.ignoreCause",
  "Effect.option",
  "Effect.orElse",
  "Effect.orElseSucceed",
  "Effect.exit",
  "Effect.result",
];
const POLICY = "failure-policy:";

/** `Effect.ignore({ log: ... })`: the one way to drop a failure that still says so. */
const ignoreLogs = (node: AstNode): boolean => {
  const first = children(node, "arguments")[0];
  return (
    first?.type === "ObjectExpression" &&
    children(first, "properties").some((property) => name(child(property, "key")) === "log")
  );
};

/** A failure becomes a value only under a written policy (`// failure-policy: <why>`), or is dropped with a log. */
export const noSilentSwallow: ArchRule = {
  id: "no-silent-swallow",
  run: (sources) =>
    sources
      .filter((file) => isShipped(file.path))
      .flatMap((file) => {
        const nodes = [...walk(file.program)];
        const loggedIgnores = new Set(
          nodes
            .filter((node) => calleeName(node) === "Effect.ignore" && ignoreLogs(node))
            .flatMap((node) => {
              const callee = child(node, "callee");
              return callee === undefined ? [] : [callee.start];
            }),
        );
        return nodes.flatMap((node) => {
          if (node.type !== "MemberExpression") return [];
          const object = name(child(node, "object"));
          const property = name(child(node, "property"));
          const reference = `${object ?? "(value)"}.${property ?? ""}`;
          let message: string | undefined;
          if (reference === "Effect.ignore") {
            if (!loggedIgnores.has(node.start))
              message =
                'Effect.ignore discards a failure unseen: Effect.ignore({ log: "Warn", message })';
          } else if (
            (SWALLOWS.includes(reference) || property === "catch") &&
            !marked(file, node, POLICY)
          ) {
            message = `${reference} turns a failure into a value: catchTag(s) for the expected failures, or a \`// ${POLICY} <why>\` comment above it`;
          }
          return message === undefined
            ? []
            : [violationAt("no-silent-swallow", file, node, message)];
        });
      }),
};
