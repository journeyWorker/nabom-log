#!/usr/bin/env bun
/**
 * The `nabom` binary: one command line, run by the atip runner (`runtime.ts`) over the tool the setup gives. The only
 * file that runs effects and reads the process: its environment, its streams and its exit code.
 *
 * Exit codes are the registry's (0 ok, 1 a bug or a negative answer, 2 refused). A cause that escapes the runner is a
 * bug: it is reported as INTERNAL through the envelope, never as a silent success.
 */
import { readFileSync } from "node:fs";
import { isJsonMode } from "@journeykit/atip";
import { setup } from "@nabom/contract";
import { Cause, Effect } from "effect";
import { emitInternal } from "./envelope.ts";
import { type CliIo, InputUnreadable } from "./io.ts";
import { runCli } from "./runtime.ts";
import { buildTool } from "./tool.ts";

const argv = process.argv.slice(2);

const read = (source: string | number) =>
  Effect.try({
    try: () => readFileSync(source, "utf8"),
    // failure-policy: an unreadable --input source is the user's input; the cause is its message
    catch: (cause) =>
      new InputUnreadable({ message: `cannot read ${String(source)}: ${String(cause)}` }),
  });

const io: CliIo = {
  stdout: (text) => Effect.sync(() => void process.stdout.write(text)),
  stderr: (text) => Effect.sync(() => void process.stderr.write(text)),
  readFile: read,
  readStdin: read(0),
  stdinIsTty: process.stdin.isTTY,
};

const program = runCli({ tool: buildTool(setup), argv, env: process.env, io }).pipe(
  // failure-policy: the entry: whatever escapes the runner is a bug, reported as INTERNAL
  Effect.catchCause((cause) => emitInternal(io, { json: isJsonMode(argv) }, Cause.pretty(cause))),
);

process.exitCode = await Effect.runPromise(program);
