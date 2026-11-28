/**
 * The atip/1 gate (`bun run check:atip`): compiles the CLI, starts the API in process on the port the fixture names,
 * runs the contract's checker (`@journeykit/atip-check`, from npm) at the level and minor nabom claims, prints what it
 * judged, and exits with the checker's code. Interface mode, as CI runs it; `--deep` is passed through for a hand run.
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { startApi } from "./test-support/api.ts";

const CHECKER = "@journeykit/atip-check@0.4.1";
const LEVEL = "L2";
const CONTRACT = "1.6";
/** The port `docs/cli/atip-fixture.ci.json` names in its `NABOM_URL`. */
const PORT = 18787;
const ROOT = join(import.meta.dirname, "..");

interface Ran {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

const run = (command: string, args: ReadonlyArray<string>): Promise<Ran> => {
  const { promise, resolve } = Promise.withResolvers<Ran>();
  execFile(
    command,
    [...args],
    { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 },
    (error, stdout, stderr) =>
      resolve({
        code: typeof error?.code === "number" ? error.code : error === null ? 0 : 1,
        stdout,
        stderr,
      }),
  );
  return promise;
};

const Report = Schema.Struct({
  ok: Schema.Boolean,
  data: Schema.optionalKey(
    Schema.Struct({
      mode: Schema.String,
      passed: Schema.Boolean,
      checks: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          result: Schema.String,
          reason: Schema.optionalKey(Schema.String),
        }),
      ),
    }),
  ),
  error: Schema.optionalKey(Schema.Struct({ code: Schema.String, message: Schema.String })),
});

const ROWS = [
  ["tri_a", "산책", "2026-11-09", "open"],
  ["tri_b", "책 읽기", "2026-11-10", "open"],
  ["tri_c", "청소", "2026-11-11", "done"],
] as const;

const scratch = await mkdtemp(
  join(process.env["RUNNER_TEMP"] ?? process.env["TMPDIR"] ?? tmpdir(), "nabom-atip-"),
);
const api = await startApi({ port: PORT });
let exit = 1;
try {
  await api.db.batch(
    ROWS.map(([id, name, on, status]) =>
      api.db
        .prepare('INSERT INTO trial_items (id, name, "on", status) VALUES (?, ?, ?, ?)')
        .bind(id, name, on, status),
    ),
  );
  const binary = join(scratch, "nabom");
  const built = await run("bun", [
    "build",
    "--compile",
    "apps/cli/src/main.ts",
    "--outfile",
    binary,
  ]);
  if (built.code !== 0) throw new Error(`bun build failed:\n${built.stdout}${built.stderr}`);
  const deep = process.argv.includes("--deep") ? ["--deep"] : [];
  const checked = await run("bunx", [
    CHECKER,
    "check",
    "--bin",
    binary,
    "--fixture",
    "docs/cli/atip-fixture.ci.json",
    "--level",
    LEVEL,
    "--contract",
    CONTRACT,
    "--json",
    ...deep,
  ]);
  const report = Schema.decodeUnknownSync(Schema.fromJsonString(Report))(checked.stdout);
  if (report.data === undefined) {
    console.log(
      `atip check ${LEVEL} contract ${CONTRACT} could not run: ${report.error?.code}: ${report.error?.message}`,
    );
  } else {
    const counts = new Map<string, number>();
    for (const check of report.data.checks)
      counts.set(check.result, (counts.get(check.result) ?? 0) + 1);
    const summary = [...counts].map(([result, count]) => `${count} ${result}`).join(", ");
    console.log(
      `atip check ${LEVEL} contract ${CONTRACT} (${report.data.mode}): ${report.data.passed ? "passed" : "failed"}; ${summary}`,
    );
    for (const check of report.data.checks.filter(
      (each) => each.result === "fail" || each.result === "unprovided",
    ))
      console.log(`  ${check.result} ${check.id}: ${check.reason ?? ""}`);
  }
  exit = checked.code;
} finally {
  await api.close();
  await rm(scratch, { recursive: true, force: true });
}
process.exitCode = exit;
