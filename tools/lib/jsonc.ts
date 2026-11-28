/**
 * JSON with comments and trailing commas: what `tsconfig.json` and `bun.lock` are. Comments and commas that stand
 * before a closing bracket are dropped outside strings; the rest is `JSON.parse`.
 */
export function parseJsonc(text: string): unknown {
  let clean = "";
  let index = 0;
  while (index < text.length) {
    const char = text.charAt(index);
    const next = text.charAt(index + 1);
    if (char === '"') {
      const start = index;
      index++;
      while (index < text.length && text.charAt(index) !== '"')
        index += text.charAt(index) === "\\" ? 2 : 1;
      index++;
      clean += text.slice(start, index);
    } else if (char === "/" && next === "/") {
      while (index < text.length && text.charAt(index) !== "\n") index++;
    } else if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      index = end === -1 ? text.length : end + 2;
    } else if (char === ",") {
      let after = index + 1;
      while (/\s/.test(text.charAt(after))) after++;
      const closing = text.charAt(after);
      if (closing !== "}" && closing !== "]") clean += char;
      index++;
    } else {
      clean += char;
      index++;
    }
  }
  return JSON.parse(clean);
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `value[key]` when `value` is an object, else undefined. */
export const field = (value: unknown, key: string): unknown =>
  isRecord(value) ? value[key] : undefined;
