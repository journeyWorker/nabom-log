import { execFile } from "node:child_process";
import { join } from "node:path";
import { envelopeProblems } from "@journeykit/atip/validate";
import { Schema } from "effect";

const MAIN = join(import.meta.dirname, "../src/main.ts");

export interface Ran {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** `bun ARGS` as a process, with `env` added to the environment. */
export const run = (
  args: ReadonlyArray<string>,
  env: Readonly<Record<string, string>> = {},
): Promise<Ran> => {
  const { promise, resolve } = Promise.withResolvers<Ran>();
  execFile("bun", [...args], { env: { ...process.env, ...env } }, (error, stdout, stderr) =>
    resolve({ code: typeof error?.code === "number" ? error.code : 0, stdout, stderr }),
  );
  return promise;
};

/** `nabom ARGS` as a person runs it. */
export const nabom = (
  args: ReadonlyArray<string>,
  env: Readonly<Record<string, string>>,
): Promise<Ran> => run([MAIN, ...args], env);

const Document = Schema.fromJsonString(Schema.Unknown);
const Answer = Schema.Struct({ ok: Schema.Boolean, data: Schema.optionalKey(Schema.Unknown) });

/** The one atip envelope on stdout: exactly one JSON line, valid against the contract's schema. */
export const envelopeOf = (ran: Ran): unknown => {
  const lines = ran.stdout.split("\n").filter((line) => line !== "");
  if (lines.length !== 1) throw new Error(`stdout holds ${lines.length} documents: ${ran.stdout}`);
  const document = Schema.decodeUnknownSync(Document)(lines[0]);
  const problems = envelopeProblems(document);
  if (problems.length > 0) throw new Error(`not an atip/1 envelope: ${problems.join("; ")}`);
  return document;
};

/** The `data` of an HTTP answer. */
export const dataOf = (text: string): unknown =>
  Schema.decodeUnknownSync(Schema.fromJsonString(Answer))(text).data;
