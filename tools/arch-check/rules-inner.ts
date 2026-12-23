/**
 * The inner packages only define things as they are read. The web's build leaves out a module of theirs that nothing is
 * taken from (`moduleSideEffects`, apps/web/vite.config.ts), so one that did its work by being read would be gone from the
 * app with nothing said: not in a test, not on the dev server, only in the build.
 */
import { violationAt, type ArchRule } from "./rule.ts";
import { child, children, name, type AstNode, type SourceFile } from "./source.ts";

const INNER = /^packages\/(contract|domain|kernel)\/src\//;

/** What runs as the file is read, and is kept by the build all the same: whoever takes the file's one export needs it. */
const ALLOWED: ReadonlyArray<{ readonly path: string; readonly call: string }> = [
  // puts `Temporal` where the runtime has none, for the library `expandRrule` calls
  { path: "packages/domain/src/schedule/expand.ts", call: "install" },
];

/** Statements that define something, or say what is taken from elsewhere. */
const DEFINES =
  /^(Import|ExportNamed|ExportDefault|ExportAll|Function|Class|Variable|TS\w+)Declaration$/;

const isAllowed = (file: SourceFile, statement: AstNode): boolean => {
  const callee = name(child(child(statement, "expression") ?? statement, "callee"));
  return ALLOWED.some((each) => each.path === file.path && each.call === callee);
};

export const innerPackagesOnlyDefine: ArchRule = {
  id: "inner-packages-only-define",
  run: (sources) =>
    sources
      .filter((file) => INNER.test(file.path))
      .flatMap((file) =>
        children(file.program, "body")
          .filter((statement) =>
            statement.type === "ImportDeclaration"
              ? children(statement, "specifiers").length === 0
              : !DEFINES.test(statement.type) && !isAllowed(file, statement),
          )
          .map((statement) =>
            violationAt(
              "inner-packages-only-define",
              file,
              statement,
              statement.type === "ImportDeclaration"
                ? "an import that takes nothing is only for what the file does as it is read, and the web's build leaves that out: export what is needed and call it"
                : "a statement that runs as the file is read is left out of the web's build when nothing is taken from the file: export a function and call it where it is needed",
            ),
          ),
      ),
};
