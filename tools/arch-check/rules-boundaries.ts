/**
 * Rules about where the program touches the outside: time, promises, the file system, JSON, running Effects and the
 * environment. docs/agents/architecture-backend.md 4 lists them with their ids.
 */
import {
  isBrowser,
  isEntry,
  isProgramBody,
  isShipped,
  marked,
  violationAt,
  type ArchRule,
} from "./rule.ts";
import { calleeName, child, children, name, walk, walkWithAncestors } from "./source.ts";

const AMBIENT_MARKER = "ambient-time:";
const AMBIENT_MEMBERS = ["Date.now", "Bun.sleep", "performance.now"];
const AMBIENT_GLOBALS = ["setTimeout", "setInterval"];

/** Time comes from `Clock`/`DateTime.now` and `Effect.sleep`/`Schedule`, so a test clock drives it. */
export const noAmbientTime: ArchRule = {
  id: "no-ambient-time",
  run: (sources) =>
    sources
      .filter((file) => isProgramBody(file.path))
      .flatMap((file) =>
        [...walk(file.program)].flatMap((node) => {
          let what: string | undefined;
          if (node.type === "MemberExpression") {
            const member = `${name(child(node, "object")) ?? ""}.${name(child(node, "property")) ?? ""}`;
            if (AMBIENT_MEMBERS.includes(member)) what = member;
          } else if (node.type === "CallExpression") {
            const callee = name(child(node, "callee"));
            if (callee !== undefined && AMBIENT_GLOBALS.includes(callee)) what = callee;
          } else if (node.type === "NewExpression") {
            if (name(child(node, "callee")) === "Date" && children(node, "arguments").length === 0)
              what = "new Date()";
          }
          return what === undefined || marked(file, node, AMBIENT_MARKER)
            ? []
            : [
                violationAt(
                  "no-ambient-time",
                  file,
                  node,
                  `${what} is ambient time: use Clock/DateTime.now, Effect.sleep/Schedule (or \`// ${AMBIENT_MARKER} <why>\`)`,
                ),
              ];
        }),
      ),
};

/** `Effect.promise` turns a rejection into a defect nobody can handle by tag. */
export const noEffectPromise: ArchRule = {
  id: "no-effect-promise",
  run: (sources) =>
    sources
      .filter((file) => isShipped(file.path))
      .flatMap((file) =>
        [...walk(file.program)]
          .filter(
            (node) =>
              node.type === "MemberExpression" &&
              name(child(node, "object")) === "Effect" &&
              name(child(node, "property")) === "promise",
          )
          .map((node) =>
            violationAt(
              "no-effect-promise",
              file,
              node,
              "Effect.promise makes a rejection a defect: use Effect.tryPromise with a tagged error in catch",
            ),
          ),
      ),
};

const SYNC_FS =
  /^(access|appendFile|chmod|chown|close|copyFile|cp|exists|fstat|lstat|mkdir|mkdtemp|open|opendir|read|readdir|readFile|readlink|realpath|rename|rm|rmdir|stat|symlink|truncate|unlink|utimes|write|writeFile)Sync$/;

/** A `*Sync` file call throws; outside `Effect.try` the throw is a defect instead of a tagged failure. */
export const noSyncFsOutsideTry: ArchRule = {
  id: "no-sync-fs-outside-try",
  run: (sources) =>
    sources
      .filter((file) => isProgramBody(file.path))
      .flatMap((file) =>
        [...walkWithAncestors(file.program)].flatMap(({ node, ancestors }) => {
          if (node.type !== "CallExpression") return [];
          const callee = child(node, "callee");
          const called =
            callee?.type === "MemberExpression" ? name(child(callee, "property")) : name(callee);
          if (called === undefined || !SYNC_FS.test(called)) return [];
          if (ancestors.some((ancestor) => calleeName(ancestor) === "Effect.try")) return [];
          return [
            violationAt(
              "no-sync-fs-outside-try",
              file,
              node,
              `${called} throws synchronously: call it inside Effect.try({ try, catch }) or use node:fs/promises in Effect.tryPromise`,
            ),
          ];
        }),
      ),
};

/** Outside JSON is decoded with a Schema, never parsed into `any`. */
export const noJsonParse: ArchRule = {
  id: "no-json-parse",
  run: (sources) =>
    sources
      .filter((file) => isShipped(file.path))
      .flatMap((file) =>
        [...walk(file.program)]
          .filter(
            (node) =>
              node.type === "MemberExpression" &&
              name(child(node, "object")) === "JSON" &&
              name(child(node, "property")) === "parse",
          )
          .map((node) =>
            violationAt(
              "no-json-parse",
              file,
              node,
              "JSON.parse is untyped: decode with a module-level Schema.decodeUnknown*(Schema.fromJsonString(X))",
            ),
          ),
      ),
};

const RUN = /^run(Promise|Fork|Sync|Callback)(Exit|With)?$|^runMain$/;

/** Only the Worker entry and the composition roots run an Effect; everything else returns it. */
export const effectRunOnlyAtEntry: ArchRule = {
  id: "effect-run-only-at-entry",
  run: (sources) =>
    sources
      .filter((file) => isShipped(file.path) && !isEntry(file.path) && !isBrowser(file.path))
      .flatMap((file) =>
        [...walk(file.program)]
          .filter((node) => {
            if (node.type === "MemberExpression") {
              const object = name(child(node, "object"));
              const property = name(child(node, "property"));
              return (
                (property !== undefined && RUN.test(property)) ||
                (object === "ManagedRuntime" && property === "make")
              );
            }
            if (node.type === "ObjectPattern")
              return children(node, "properties").some((property) =>
                RUN.test(name(child(property, "key")) ?? ""),
              );
            return false;
          })
          .map((node) =>
            violationAt(
              "effect-run-only-at-entry",
              file,
              node,
              "Effects run only at the entry (main.ts, app-layer*.ts): return the Effect instead",
            ),
          ),
      ),
};

/** The environment is read through `Config`, or by the entry. */
export const envOnlyAtEntry: ArchRule = {
  id: "env-only-at-entry",
  run: (sources) =>
    sources
      .filter((file) => isShipped(file.path) && !isEntry(file.path) && !isBrowser(file.path))
      .flatMap((file) =>
        [...walk(file.program)]
          .filter((node) => {
            if (node.type !== "MemberExpression" || name(child(node, "property")) !== "env")
              return false;
            const object = name(child(node, "object"));
            return object === "process" || object === "Bun";
          })
          .map((node) =>
            violationAt(
              "env-only-at-entry",
              file,
              node,
              "the environment is read through Config (or by the entry), never directly",
            ),
          ),
      ),
};
