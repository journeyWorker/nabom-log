#!/usr/bin/env bun
/**
 * The `nabom` binary: one command line, run by the atip runner (`runtime.ts`) over the tool the setup gives. The only
 * file that runs effects and reads the process: its environment, its streams and its exit code.
 *
 * Exit codes are the registry's (0 ok, 1 a bug or a negative answer, 2 refused). A cause that escapes the runner is a
 * bug: it is reported as INTERNAL through the envelope, never as a silent success.
 */
import * as BunFileSystem from "@effect/platform-bun/BunFileSystem";
import * as BunStdio from "@effect/platform-bun/BunStdio";
import { isJsonMode } from "@journeykit/atip";
import { setup } from "@nabom/contract";
import {
  Cause,
  Effect,
  FileSystem,
  Layer,
  ManagedRuntime,
  type PlatformError,
  Stdio,
  Stream,
} from "effect";
import { emitInternal } from "./envelope.ts";
import { type CliIo, InputUnreadable } from "./io.ts";
import { runCli } from "./runtime.ts";
import { buildTool } from "./tool.ts";

const argv = process.argv.slice(2);

// a byte order mark stays in the text: a document that begins with one is not JSON
const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });

/** The text of an --input source. One that cannot be read is the user's input; what the system said is in the message. */
const textOf = (source: string, bytes: Effect.Effect<Uint8Array, PlatformError.PlatformError>) =>
  bytes.pipe(
    Effect.map((read) => utf8.decode(read)),
    Effect.mapError((error) => {
      const said = error.cause instanceof Error ? error.cause : error;
      return new InputUnreadable({ message: `cannot read ${source}: ${String(said)}` });
    }),
  );

const program = Effect.gen(function* () {
  const files = yield* FileSystem.FileSystem;
  const stdio = yield* Stdio.Stdio;
  const io: CliIo = {
    stdout: (text) => Effect.sync(() => void process.stdout.write(text)),
    stderr: (text) => Effect.sync(() => void process.stderr.write(text)),
    readFile: (path) => textOf(path, files.readFile(path)),
    readStdin: textOf("stdin", Stream.mkUint8Array(stdio.stdin)),
    stdinIsTty: process.stdin.isTTY,
  };
  return yield* runCli({ tool: buildTool(setup), argv, env: process.env, io }).pipe(
    // failure-policy: the entry: whatever escapes the runner is a bug, reported as INTERNAL
    Effect.catchCause((cause) => emitInternal(io, { json: isJsonMode(argv) }, Cause.pretty(cause))),
  );
});

const runtime = ManagedRuntime.make(Layer.mergeAll(BunFileSystem.layer, BunStdio.layer));
process.exitCode = await runtime.runPromise(program);
await runtime.dispose();
