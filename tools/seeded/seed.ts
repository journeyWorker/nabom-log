/**
 * A seeded violation: the files that break exactly one check, the command that runs the check and the text its output
 * must carry when it catches them. `check:seeded` writes the files, runs the command, requires a non-zero exit and the
 * text, and removes the files again.
 */
export interface Seed {
  /** What is proven, printed as `ok`/`MISS <check>`: the check and the rule inside it. */
  readonly check: string;
  /** Path relative to the tree the seed runs in -> content. Directories that do not exist are created and removed. */
  readonly files: Readonly<Record<string, string>>;
  /**
   * Where the seed runs. `repo` (default): the files go into the checked-out tree and the command runs there.
   * `scratch`: a fresh temporary tree holding `copy` (files taken from the repo) and `files`.
   */
  readonly tree?: "repo" | "scratch";
  /** Files of the repo a scratch tree starts with (a tsconfig, a package.json). */
  readonly copy?: ReadonlyArray<string>;
  /** The command and its arguments. `{repo}` is the repo's root, `{root}` the tree the seed runs in. */
  readonly command: ReadonlyArray<string>;
  /** Text that must appear in the output: the rule that caught the seed, and where (every text of a list). */
  readonly expect: string | ReadonlyArray<string>;
}

export const isSeed = (value: unknown): value is Seed =>
  typeof value === "object" &&
  value !== null &&
  "check" in value &&
  typeof value.check === "string" &&
  "files" in value &&
  typeof value.files === "object" &&
  "command" in value &&
  Array.isArray(value.command) &&
  "expect" in value &&
  (typeof value.expect === "string" || Array.isArray(value.expect));
