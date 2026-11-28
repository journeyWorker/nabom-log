/**
 * Rules of this repo's own structure: what a plugin owns. A plugin is a module folder (`packages/domain/src/<id>/`,
 * `packages/contract/src/<id>/` or the file `<id>.ts`, `packages/application/src/<id>/`) and canon subject; the names
 * it declares are its own and are declared once.
 */
import { isShipped, violationAt, type ArchRule, type Violation } from "./rule.ts";
import {
  child,
  children,
  lineOf,
  name,
  stringValue,
  walk,
  type AstNode,
  type SourceFile,
} from "./source.ts";

const PLUGIN_LAYERS = /^packages\/(?:domain|contract|application)\/src\/([^/]+?)(?:\.ts|\/)/;

/** The plugin a file belongs to: the folder (or file) directly below the `src/` of a layer package. */
const pluginOf = (path: string): string | undefined => PLUGIN_LAYERS.exec(path)?.[1];

interface Declaration {
  readonly kind: string;
  readonly key: string;
  readonly file: SourceFile;
  readonly node: AstNode;
  /** The plugin that has to own the declaration; undefined when the name carries no plugin prefix. */
  readonly prefix: string | undefined;
}

const prefixOf = (literal: string): string | undefined => {
  const slash = literal.indexOf("/");
  return slash > 0 ? literal.slice(0, slash) : undefined;
};

const keysOf = (object: AstNode | undefined): ReadonlyArray<AstNode> =>
  object?.type === "ObjectExpression" ? children(object, "properties") : [];

const declarationsIn = (file: SourceFile): ReadonlyArray<Declaration> =>
  [...walk(file.program)].flatMap((node): ReadonlyArray<Declaration> => {
    if (node.type !== "CallExpression") return [];
    const callee = name(child(node, "callee"));
    const [first, second] = children(node, "arguments");
    const literal = stringValue(first);
    if (callee === "EventEnvelope" && literal !== undefined)
      return [{ kind: "event type", key: literal, file, node, prefix: prefixOf(literal) }];
    if (callee === "sqliteTable" && literal !== undefined)
      return [{ kind: "table", key: literal, file, node, prefix: undefined }];
    if (callee !== "definePort" || literal === undefined) return [];
    const own: Array<Declaration> = [
      { kind: "port name", key: literal, file, node, prefix: prefixOf(literal) },
    ];
    const prefix = prefixOf(literal);
    const sections = second?.type === "ObjectExpression" ? children(second, "properties") : [];
    for (const section of sections) {
      const kind =
        name(child(section, "key")) === "collections"
          ? "collection"
          : name(child(section, "key")) === "operations"
            ? "root operation"
            : undefined;
      if (kind === undefined) continue;
      for (const entry of keysOf(child(section, "value"))) {
        const key = stringValue(child(entry, "key"));
        if (key !== undefined) own.push({ kind, key, file, node: entry, prefix });
      }
    }
    return own;
  });

/**
 * Every port name, collection, root operation and event type is declared once, and a plugin declares only its own:
 * a port name and an event type start with the id of the folder they are written in (`trial/Trial`, `trial/ItemAdded`
 * in `trial`), a collection or an operation name is not declared by two ports, a table by two schemas. A route,
 * a command or a journal entry has one owner.
 */
export const pluginOwnsItsNames: ArchRule = {
  id: "plugin-owns-its-names",
  run: (sources) => {
    const declarations = sources
      .filter((file) => isShipped(file.path))
      .flatMap((file) => declarationsIn(file));
    return declarations.flatMap((declaration): ReadonlyArray<Violation> => {
      const { kind, key, file, node } = declaration;
      const at = (message: string): Violation =>
        violationAt("plugin-owns-its-names", file, node, message);
      const out: Array<Violation> = [];
      const plugin = pluginOf(file.path);
      if ((kind === "port name" || kind === "event type") && declaration.prefix === undefined)
        out.push(at(`${kind} "${key}" must be written <plugin>/<Name>`));
      else if (kind === "port name" || kind === "event type") {
        if (plugin === undefined)
          out.push(
            at(
              `${kind} "${key}" is declared outside a plugin folder: declare it in the folder of plugin "${declaration.prefix}"`,
            ),
          );
        else if (plugin !== declaration.prefix)
          out.push(
            at(
              `${kind} "${key}" belongs to plugin "${declaration.prefix}" but is declared in the folder of plugin "${plugin}"`,
            ),
          );
      }
      const first = declarations.find((other) => other.kind === kind && other.key === key);
      if (first !== undefined && first !== declaration)
        out.push(
          at(
            `${kind} "${key}" is already declared at ${first.file.path}:${lineOf(first.file.text, first.node.start)}: a name belongs to one plugin`,
          ),
        );
      return out;
    });
  },
};
