#!/usr/bin/env bun
/**
 * The `nabom` binary: one command line, run by the atip runner over the tool the setup gives. The only file that runs
 * effects and reads the process: its arguments, its environment, its streams and its exit code.
 *
 * Exit codes are atip's: 0 done, 2 refused and nothing changed, 1 anything else, a bug included (INTERNAL).
 */
import { processIo, runCli } from "@monotide/atip";
import { setup } from "@nabom/contract";
import { Effect, Ref } from "effect";
import { FetchHttpClient } from "effect/http";
import { Api, MadeKey } from "./client.ts";
import { emit } from "./envelope.ts";
import { serverOf } from "./server.ts";
import { buildTool } from "./tool.ts";

/** The words atip answers in text of its own, when no `--json` asks for an envelope. */
const OWN_TEXT: ReadonlyArray<string> = ["--help", "-h", "--version", "-V"];

const argv = process.argv.slice(2);
const dashes = argv.indexOf("--");
const options = dashes < 0 ? argv : argv.slice(0, dashes);
const json = options.includes("--json");

const program = Effect.gen(function* () {
  const tool = buildTool(setup);
  const io = processIo();
  if (!json && options.some((word) => OWN_TEXT.includes(word)))
    return yield* runCli(tool, argv, io);
  // every other answer is asked for as its envelope, and `emit` prints it for a script or for a person
  const utf8 = new TextDecoder();
  return yield* runCli(tool, json ? argv : ["--json", ...argv], {
    ...io,
    stdout: (chunk) => emit(io, tool, json, typeof chunk === "string" ? chunk : utf8.decode(chunk)),
  });
}).pipe(
  Effect.provideService(Api, {
    base: serverOf(process.env),
    token: process.env["NABOM_TOKEN"],
  }),
  Effect.provideServiceEffect(MadeKey, Ref.make<string | undefined>(undefined)),
  Effect.provide(FetchHttpClient.layer),
);

process.exitCode = await Effect.runPromise(program);
