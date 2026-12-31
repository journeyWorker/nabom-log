import { CONTRACT, type Tool } from "@monotide/atip";

/**
 * The self-description of nabom as one plain JSON document: the tree, each collection, each operation with its document
 * and its schemas, and the error registry: what `nabom schema` answers, whole. Deterministic (no time, no path), so
 * `bun run gen:check` compares the written `docs/cli/nabom.cli.json` byte for byte.
 */
export const cliDocuments = (tool: Tool<unknown>) => {
  const catalog = tool.catalog("cli");
  return {
    tool: tool.name,
    contract: CONTRACT,
    contractVersion: catalog.contractVersion,
    level: catalog.level,
    tree: catalog.tree,
    collections: [...catalog.collections.values()],
    operations: [...catalog.operations.values()].map(({ document, schemas }) => ({
      document,
      schemas,
    })),
    errors: catalog.errors,
  };
};
