/**
 * How CI splits one run of the tests over the jobs of `tests` (`.github/workflows/ci.yml`): `--shard=<job>/<jobs>` with
 * the sequencer below (`vite.config.ts`), which weighs each file by the seconds it took in an earlier full run
 * (`tools/test-times.json`, written by `tools/test-times.ts`) and not by the count of files. Every job computes the
 * same plan from the same list and the same table, writes the list it split to `NABOM_SHARD_PLAN`, and
 * `tools/check-junit-files.ts --shards` holds the jobs' reports to it: no file is left out and none runs twice.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { BaseSequencer, type TestSpecification } from "vite-plus/test/node";

/**
 * What the audit, `bun run check` and the web build take of the first job, in file seconds: under 20 s of its time (run
 * 51283240523: 12 s of `check`, 4 s of the build), in which its workers would have run some 60 s of files.
 */
export const FIRST_JOB_ALSO = 60;

/** One job's part of a run: what `NABOM_SHARD_PLAN` holds. `text`: a change of text only, which runs no test. */
export interface Plan {
  readonly index: number;
  readonly count: number;
  readonly all: ReadonlyArray<string>;
  readonly mine: ReadonlyArray<string>;
  readonly text?: boolean;
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

type Kind = "screen" | "browser" | "other";
const kindOf = (file: string): Kind => {
  if (file.endsWith("-dom.test.tsx")) return "screen";
  return file.endsWith("-browser.test.ts") ? "browser" : "other";
};

/**
 * The seconds a file is taken to need: the table's, or for a file the table has not (a new one) the median of its kind,
 * a screen's (`-dom`), a real Chrome's (`-browser`) or another. A file the table has and the run has not is nothing:
 * only the run's files are weighed.
 */
export const weigher = (times: Readonly<Record<string, number>>): ((file: string) => number) => {
  const median = (kind: Kind): number => {
    const values = Object.entries(times)
      .filter(([file]) => kindOf(file) === kind)
      .map(([, seconds]) => seconds)
      .sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)] ?? 1;
  };
  const unknown = { screen: median("screen"), browser: median("browser"), other: median("other") };
  return (file) => times[file] ?? unknown[kindOf(file)];
};

/**
 * The files of each job: the longest first, each to the job with the least so far. The first starts at `head`, what it
 * does beside the tests: nothing in a run of the browser files.
 */
export const split = (
  files: ReadonlyArray<string>,
  count: number,
  weigh: (file: string) => number,
  head: number = files.every((file) => kindOf(file) === "browser") ? 0 : FIRST_JOB_ALSO,
): ReadonlyArray<ReadonlyArray<string>> => {
  const jobs = Array.from({ length: count }, (_, at) => ({
    load: at === 0 ? head : 0,
    files: [] as Array<string>,
  }));
  for (const file of files.toSorted((a, b) => weigh(b) - weigh(a) || byName(a, b))) {
    const job = jobs.reduce((least, each) => (each.load < least.load ? each : least));
    job.files.push(file);
    job.load += weigh(file);
  }
  return jobs.map((job) => job.files);
};

const seconds: Readonly<Record<string, number>> = JSON.parse(
  readFileSync(join(import.meta.dirname, "test-times.json"), "utf8"),
);
const weigh = weigher(seconds);

/** Vitest's sequencer, splitting and ordering a sharded run by time; a run with no `--shard` is ordered as vitest does. */
export class TimedSequencer extends BaseSequencer {
  private fileOf(spec: TestSpecification): string {
    return relative(this.ctx.config.root, spec.moduleId);
  }

  override async shard(specs: Array<TestSpecification>): Promise<Array<TestSpecification>> {
    const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 };
    const all = specs.map((spec) => this.fileOf(spec)).sort(byName);
    const mine = split(all, count, weigh)[index - 1] ?? [];
    const path = process.env["NABOM_SHARD_PLAN"];
    if (path !== undefined) {
      const plan: Plan = { index, count, all, mine };
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(plan));
    }
    const taken = new Set(mine);
    return specs.filter((spec) => taken.has(this.fileOf(spec)));
  }

  override async sort(specs: Array<TestSpecification>): Promise<Array<TestSpecification>> {
    if (this.ctx.config.shard === undefined) return super.sort(specs);
    return specs.toSorted(
      (a, b) =>
        weigh(this.fileOf(b)) - weigh(this.fileOf(a)) || byName(this.fileOf(a), this.fileOf(b)),
    );
  }
}
