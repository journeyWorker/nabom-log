import { readFileSync } from "node:fs";
import { field } from "../lib/jsonc.ts";

// This command runs under Bun. The root tsconfig only includes Node types.
declare const Bun: { readonly YAML: { parse(text: string): unknown } };

interface Layer {
  readonly name: string;
  readonly paths: ReadonlyArray<string>;
  readonly packages: ReadonlyArray<string>;
  readonly mayImport: ReadonlyArray<string>;
}

function strings(value: unknown, key: string): ReadonlyArray<string> {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && item !== ""))
    throw new Error(`layers: ${key} must list nonempty strings`);
  return value;
}

function layersOf(path: string): ReadonlyArray<Layer> {
  const document: unknown = Bun.YAML.parse(readFileSync(path, "utf8"));
  const pack = field(field(document, "packs"), "effect-ts");
  const layers = field(field(pack, "config"), "layers");
  if (!Array.isArray(layers) || layers.length === 0)
    throw new Error(".agent-packs.yaml: no Effect layers declared");
  const parsed = layers.map((value: unknown): Layer => {
    const name = field(value, "name");
    const paths = strings(field(value, "paths"), "paths");
    if (typeof name !== "string" || !/^[a-z][a-z\d-]*$/.test(name) || paths.length === 0)
      throw new Error("layers: each layer needs a unique name and at least one path");
    return {
      name,
      paths,
      packages: strings(field(value, "packages"), "packages"),
      mayImport: strings(field(value, "mayImport"), "mayImport"),
    };
  });
  const names = new Set(parsed.map(({ name }) => name));
  if (
    names.size !== parsed.length ||
    parsed.some((layer) => layer.mayImport.some((name) => !names.has(name)))
  )
    throw new Error("layers: duplicate or unknown layer name");
  return parsed;
}

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function pathPattern(glob: string): string {
  // The declaration uses literal paths, a single-segment *, and a trailing /**.
  if (!/^[a-zA-Z0-9_./*-]+$/.test(glob) || /\*\*./.test(glob))
    throw new Error(`layers: unsupported path glob ${glob}`);
  return glob
    .split(/(\*\*|\*)/)
    .map((part) => {
      if (part === "**") return ".*";
      return part === "*" ? "[^/]*" : escapeRegex(part);
    })
    .join("");
}

/** Translate the same ordered layer membership used by pack-effect-ts into workspace graph rules. */
export function layerCruiseRules(path: string) {
  const earlier: string[] = [];
  const scopes = layersOf(path).map((layer) => {
    const paths = layer.paths.map(pathPattern);
    const excluded = earlier.length > 0 ? `(?!(?:${earlier.join("|")})$)` : "";
    earlier.push(...paths);
    const from = `^${excluded}(?:${paths.join("|")})$`;
    const packages = layer.packages.map((name) => `^${escapeRegex(name)}(?:/|$)`);
    return { ...layer, from, to: [from, ...packages].join("|") };
  });
  return scopes.flatMap(({ name, from, mayImport }) => {
    const denied = scopes.filter((layer) => layer.name !== name && !mayImport.includes(layer.name));
    return denied.length === 0
      ? []
      : [
          {
            name: `layer-imports-${name}`,
            severity: "error",
            from: { path: from },
            to: { path: denied.map((layer) => layer.to).join("|") },
          },
        ];
  });
}
