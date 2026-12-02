/**
 * Rules of the web app (`apps/web`). Screen copy lives in the message catalogs `apps/web/messages/**` and nowhere else
 * (the screen never judges the plan: no word of `DENYLIST` appears), and a component file stays small.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isTest, violationAt, type ArchRule, type Violation } from "./rule.ts";
import { lineCount, lineOf, listFiles, walk, type AstNode, type SourceFile } from "./source.ts";

/** Words that grade the plan or the person; the screen says what happened and what to do instead. */
export const DENYLIST = ["연체", "실패", "놓쳤", "깨졌"];
export const MAX_COMPONENT_LINES = 400;

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
const WEB_SRC = /^apps\/web\/src\//;

const webSources = (sources: ReadonlyArray<SourceFile>): ReadonlyArray<SourceFile> =>
  sources.filter((file) => WEB_SRC.test(file.path) && !isTest(file.path));

/** The text the screen can show: string literals, template parts and JSX text. A regular expression is not text. */
const textOf = (node: AstNode): string | undefined => {
  if (node.type === "Literal") {
    if (Reflect.get(node, "regex") !== undefined) return undefined;
    const value: unknown = Reflect.get(node, "value");
    return typeof value === "string" ? value : undefined;
  }
  if (node.type === "JSXText") {
    const value: unknown = Reflect.get(node, "value");
    return typeof value === "string" ? value : undefined;
  }
  if (node.type === "TemplateElement") {
    const value: unknown = Reflect.get(node, "value");
    const raw = typeof value === "object" && value !== null ? Reflect.get(value, "raw") : undefined;
    return typeof raw === "string" ? raw : undefined;
  }
  return undefined;
};

/** Screen copy is a catalog message: a string, template or JSX text with Hangul in `apps/web/src` fails. */
export const noRawKorean: ArchRule = {
  id: "no-raw-korean",
  run: (sources) =>
    webSources(sources).flatMap((file) =>
      [...walk(file.program)]
        .filter((node) => HANGUL.test(textOf(node) ?? ""))
        .map((node) =>
          violationAt(
            "no-raw-korean",
            file,
            node,
            "Korean screen text belongs in apps/web/messages/<locale>/<group>.json: use the message",
          ),
        ),
    ),
};

const denied = (text: string): ReadonlyArray<string> =>
  DENYLIST.filter((word) => text.includes(word));

/** The catalogs and the web's source never use a word that grades the plan. */
export const copyDenylist: ArchRule = {
  id: "copy-denylist",
  run: (sources, { root }) => {
    const fromCode = webSources(sources).flatMap((file) =>
      [...walk(file.program)].flatMap((node) =>
        denied(textOf(node) ?? "").map((word) =>
          violationAt(
            "copy-denylist",
            file,
            node,
            `"${word}" judges the plan: say what happened and what can be done`,
          ),
        ),
      ),
    );
    const fromCatalogs = listFiles(root, "apps/web/messages", (path) =>
      path.endsWith(".json"),
    ).flatMap((path): ReadonlyArray<Violation> => {
      const text = readFileSync(join(root, path), "utf8");
      return DENYLIST.flatMap((word) => {
        const at = text.indexOf(word);
        return at === -1
          ? []
          : [
              {
                rule: "copy-denylist",
                path,
                line: lineOf(text, at),
                message: `"${word}" judges the plan: say what happened and what can be done`,
              },
            ];
      });
    });
    return [...fromCode, ...fromCatalogs];
  },
};

/** A component file (`ui/*.tsx`) is read in one sitting: 400 lines at most, no baseline. */
export const maxComponentSize: ArchRule = {
  id: "max-component-size",
  run: (sources) =>
    webSources(sources)
      .filter((file) => /(^|\/)ui\/[^/]+\.tsx$/.test(file.path))
      .flatMap((file) => {
        const lines = lineCount(file.text);
        return lines > MAX_COMPONENT_LINES
          ? [
              {
                rule: "max-component-size",
                path: file.path,
                line: MAX_COMPONENT_LINES + 1,
                message: `${lines} lines (limit ${MAX_COMPONENT_LINES}): split the component`,
              },
            ]
          : [];
      }),
};

/** The DOM elements that take a press or text: a screen gets them only through `shared/ui`. */
export const RAW_INTERACTIVE = ["button", "input", "select", "textarea", "a"];
const SCREEN_LAYERS = /^apps\/web\/src\/(pages|widgets|features|entities|app)\//;

const tagOf = (opening: AstNode): string | undefined => {
  const element = Reflect.get(opening, "name");
  if (typeof element !== "object" || element === null) return undefined;
  const text: unknown = Reflect.get(element, "name");
  return typeof text === "string" ? text : undefined;
};

/** An element that is the DOM's own (`<div>`), not a component (`<Button>`): its tag starts with a lower-case letter. */
const isDomTag = (tag: string): boolean => /^[a-z]/.test(tag);

/** Whether the opening element carries an `onClick` attribute. */
const hasOnClick = (opening: AstNode): boolean => {
  const attributes: unknown = Reflect.get(opening, "attributes");
  return (
    Array.isArray(attributes) &&
    attributes.some((attribute) => {
      if (typeof attribute !== "object" || attribute === null) return false;
      if (Reflect.get(attribute, "type") !== "JSXAttribute") return false;
      const name: unknown = Reflect.get(attribute, "name");
      return typeof name === "object" && name !== null && Reflect.get(name, "name") === "onClick";
    })
  );
};

/**
 * Behaviour comes from Radix (`radix-ui`) and Avara items (D92) and the look from `tokens.css`, and both live in `shared/ui`. A page,
 * widget, feature or entity does not write a raw `<button>`, `<input>`, `<select>`, `<textarea>` or `<a>`, nor an
 * `onClick` on a DOM element: it uses the component, so every press has one pressed state, one focus ring and one hit
 * area. An `onClick` on a component (`<Button onClick>`) is how a component takes its press, and is allowed.
 */
export const interactionViaSharedUi: ArchRule = {
  id: "interaction-via-shared-ui",
  run: (sources) =>
    webSources(sources)
      .filter((file) => SCREEN_LAYERS.test(file.path) && file.path.endsWith(".tsx"))
      .flatMap((file) =>
        [...walk(file.program)].flatMap((node) => {
          if (node.type !== "JSXOpeningElement") return [];
          const tag = tagOf(node);
          if (tag === undefined) return [];
          const found: Violation[] = [];
          if (RAW_INTERACTIVE.includes(tag))
            found.push(
              violationAt(
                "interaction-via-shared-ui",
                file,
                node,
                `a raw <${tag}> in a screen: use the shared/ui component`,
              ),
            );
          if (isDomTag(tag) && hasOnClick(node))
            found.push(
              violationAt(
                "interaction-via-shared-ui",
                file,
                node,
                `onClick on a DOM element (<${tag}>) in a screen: a press is \`onClick\` on a shared/ui component`,
              ),
            );
          return found;
        }),
      ),
};

/** A name an import takes from a module: `{ useReducedMotion }` and `{ useReducedMotion as reduced }` alike. */
const importedName = (specifier: AstNode): string | undefined => {
  const imported: unknown = Reflect.get(specifier, "imported");
  if (typeof imported !== "object" || imported === null) return undefined;
  const name: unknown = Reflect.get(imported, "name");
  return typeof name === "string" ? name : undefined;
};

/**
 * Reduced motion is read through the app's own `useReducedMotion` (`shared/ui/motion`), which follows the device's setting
 * while a screen is open; Motion's reads it once, when a component is first drawn, and a step open when the setting is
 * turned on would go on moving (C-28 of the design review of 2026.12.02-7, D128).
 */
export const reducedMotionFollowed: ArchRule = {
  id: "reduced-motion-followed",
  run: (sources) =>
    webSources(sources).flatMap((file) =>
      [...walk(file.program)].flatMap((node) => {
        if (node.type !== "ImportDeclaration") return [];
        const source: unknown = Reflect.get(node, "source");
        const from =
          typeof source === "object" && source !== null ? Reflect.get(source, "value") : undefined;
        if (from !== "motion/react") return [];
        const specifiers: unknown = Reflect.get(node, "specifiers");
        const takes =
          Array.isArray(specifiers) &&
          specifiers.some((specifier: AstNode) => importedName(specifier) === "useReducedMotion");
        return takes
          ? [
              violationAt(
                "reduced-motion-followed",
                file,
                node,
                "Motion's useReducedMotion reads the setting once: use the one of shared/ui/motion, which follows it",
              ),
            ]
          : [];
      }),
    ),
};
