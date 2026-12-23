/**
 * The failures of a CI test job, said the moment each one is known (`--reporter=./tools/ci-failures.ts`,
 * `.github/workflows/ci.yml`): an error annotation and a line of the job's summary. Vitest's own reporters write theirs
 * when the whole run is over, and a step or a job that runs out of its time never gets there (issue 147).
 */
import { appendFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";
import type { Reporter, TestCase, TestModule, TestSuite, Vitest } from "vite-plus/test/node";

interface Failure {
  readonly message: string;
  readonly stacks?: ReadonlyArray<{
    readonly file: string;
    readonly line: number;
    readonly column: number;
  }>;
}

/** The text of a workflow command (`::error …::text`): the runner reads one line, and takes these back. */
const data = (text: string): string =>
  text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
const property = (text: string): string => data(text).replaceAll(":", "%3A").replaceAll(",", "%2C");

export default class CiFailures implements Reporter {
  private vitest: Vitest | undefined;

  onInit(vitest: Vitest): void {
    this.vitest = vitest;
  }

  onTestCaseResult(test: TestCase): void {
    const result = test.result();
    if (result.state === "failed") this.say(test.module, test.fullName, result.errors);
  }

  /** A `beforeAll` or `afterAll` of a group that failed. */
  onTestSuiteResult(suite: TestSuite): void {
    this.say(suite.module, suite.fullName, suite.errors());
  }

  /** A file that could not be read, or whose own hooks failed. */
  onTestModuleEnd(module: TestModule): void {
    this.say(module, module.relativeModuleId, module.errors());
  }

  /** What no test can be blamed for: known only when the run is over. */
  onTestRunEnd(_: ReadonlyArray<TestModule>, unhandled: ReadonlyArray<Failure>): void {
    this.say(undefined, "Unhandled error", unhandled);
  }

  private say(
    module: TestModule | undefined,
    name: string,
    failures: ReadonlyArray<Failure>,
  ): void {
    const failure = failures[0];
    if (failure === undefined) return;
    const file = module?.relativeModuleId;
    // the line of the test file when the stack passes through it
    const at = failure.stacks?.find((stack) => stack.file === module?.moduleId);
    const properties = [
      ...(file === undefined ? [] : [`file=${property(file)}`]),
      ...(at === undefined ? [] : [`line=${at.line}`, `col=${at.column}`]),
      `title=${property(name)}`,
    ].join(",");
    const message = stripVTControlCharacters(failures.map((each) => each.message).join("\n"));
    this.vitest?.logger.log(`\n::error ${properties}::${data(message)}`);
    const summary = process.env["GITHUB_STEP_SUMMARY"];
    if (summary !== undefined)
      appendFileSync(summary, `- 실패: \`${file === undefined ? "" : `${file} > `}${name}\`\n`);
  }
}
