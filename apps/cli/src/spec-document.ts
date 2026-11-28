import { CONTRACT, CONTRACT_VERSION, type JsonObject, type Tool } from "@journeykit/atip";

/**
 * The self-description of nabom as one plain JSON document: the tree, each group, each command with its document and
 * its schemas, and the error registry. Deterministic (no time, no path), so `bun run gen:check` compares the written
 * `docs/cli/nabom.cli.json` byte for byte.
 */
export const cliDocuments = (tool: Tool): JsonObject => ({
  tool: tool.name,
  contract: CONTRACT,
  contractVersion: CONTRACT_VERSION,
  level: tool.level,
  tree: tool.tree(),
  groups: tool.groups.flatMap((group) => tool.group(group.name) ?? []),
  commands: tool.listed.map((command) => {
    const document = tool.document(command);
    return { document, schemas: tool.schemas(command) };
  }),
  errors: tool.errors.map((row) => ({
    code: row.code,
    exit: row.exit,
    retryable: row.retryable,
    meaning: row.meaning,
    fix: row.fix,
    ...(row.reasons === undefined
      ? {}
      : {
          reasons: row.reasons.map((each) => ({
            reason: each.reason,
            meaning: each.meaning,
            fix: each.fix,
          })),
        }),
  })),
});
