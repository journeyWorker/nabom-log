import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { blockOf } from "./rules-tokens.ts";

const REF = "daf289f1399351aa86ab419a4de8e66309788cc8";
const LEDGER = "repos/KantoRegion/vivid-ui/contents/docs/tokens/ledger.tokens.json";
const EXTENSION = "io.github.journeyworker.vivid-ui";
const TOKENS = new URL("../../apps/web/src/app/styles/tokens.css", import.meta.url);

type Role = { path: string; property: string | null };
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function collectRoles(node: unknown, path: string, roles: Role[]): void {
  if (!object(node)) return;
  if (Object.hasOwn(node, "$value")) {
    const extensions = node.$extensions;
    const vivid = object(extensions) ? extensions[EXTENSION] : undefined;
    const property = object(vivid) ? vivid.property : undefined;
    roles.push({ path, property: typeof property === "string" ? property : null });
    return;
  }
  for (const [name, member] of Object.entries(node)) {
    if (!name.startsWith("$")) collectRoles(member, path ? `${path}.${name}` : name, roles);
  }
}

export function compareVividTokens(ledger: unknown, css: string) {
  const vividRoles: Role[] = [];
  collectRoles(ledger, "", vividRoles);
  if (vividRoles.length === 0) throw new Error("The vivid ledger has no DTCG tokens");

  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const light = blockOf(source, ":root");
  const dark = blockOf(source, ".dark");
  const shared = new Set(blockOf(source, "@theme static").keys());
  // The inline block projects roles into Tailwind; only its derived radius scale defines roles.
  for (const name of blockOf(source, "@theme inline").keys()) {
    if (name.startsWith("--radius-")) shared.add(name);
  }
  const nabom = new Set([...light.keys(), ...dark.keys(), ...shared]);
  const vivid = new Set<string>();
  const matchedPaths: string[] = [];
  const vividOnlyPaths: string[] = [];
  for (const { path, property } of vividRoles) {
    const scope = path.startsWith("light.") ? light : path.startsWith("dark.") ? dark : shared;
    if (property !== null) vivid.add(property);
    (property !== null && scope.has(property) ? matchedPaths : vividOnlyPaths).push(path);
  }
  return {
    cssVariables: {
      matched: [...nabom].filter((name) => vivid.has(name)).sort(),
      nabomOnly: [...nabom].filter((name) => !vivid.has(name)).sort(),
      vividOnly: [...vivid].filter((name) => !nabom.has(name)).sort(),
    },
    // Repeated properties can cover several paths; this does not attest to density or value parity.
    vividPaths: { matched: matchedPaths.sort(), vividOnly: vividOnlyPaths.sort() },
  };
}

if (import.meta.main) {
  const raw = execFileSync(
    "gh",
    ["api", "-H", "Accept: application/vnd.github.raw+json", `${LEDGER}?ref=${REF}`],
    { encoding: "utf8", timeout: 20_000 },
  );
  const report = compareVividTokens(JSON.parse(raw), readFileSync(TOKENS, "utf8"));
  const { cssVariables, vividPaths } = report;
  console.log(
    JSON.stringify(
      {
        ref: REF,
        counts: {
          matched: cssVariables.matched.length,
          nabomOnly: cssVariables.nabomOnly.length,
          vividOnly: cssVariables.vividOnly.length,
          vividPaths: vividPaths.matched.length + vividPaths.vividOnly.length,
        },
        ...report,
      },
      null,
      2,
    ),
  );
}
