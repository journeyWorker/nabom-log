import { DataSpec } from "@nabom/contract";
import { scopesOf } from "@nabom/domain";
import { type Plugin, StoreFailed } from "@nabom/kernel";
import { Effect, Layer, Result } from "effect";
import { AckSink } from "../ports/ack.ts";
import { Blobs } from "../ports/blobs.ts";
import { Data } from "../ports/data.ts";
import { DataStore } from "../ports/data-store.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { JournalReader } from "../ports/journal-reader.ts";
import { exportView, createExport, findExport } from "./exports.ts";
import { applyImport, closeImport, findImport, importView } from "./imports.ts";

/**
 * The `data` plugin: what changed in a person's journal since the device last looked (`events.summarize`); the export of
 * all of a person's records, and the restore of a file into them, which are jobs of several steps (ADR 0014).
 */
export const data = (): Plugin<
  "data",
  Data,
  JournalReader | DataStore | Blobs | JobStarter | DayStarts
> => ({
  id: "data",
  ports: [{ spec: DataSpec, tag: Data }],
  layer: Layer.effect(
    Data,
    Effect.gen(function* () {
      const journal = yield* JournalReader;
      const store = yield* DataStore;
      const blobs = yield* Blobs;
      const starter = yield* JobStarter;
      const days = yield* DayStarts;
      const services = <A, E>(
        effect: Effect.Effect<A, E, DataStore | Blobs | JobStarter | DayStarts>,
      ) =>
        effect.pipe(
          Effect.provideService(DayStarts, days),
          Effect.provideService(DataStore, store),
          Effect.provideService(Blobs, blobs),
          Effect.provideService(JobStarter, starter),
        );
      return Data.of({
        "events.summarize": Effect.fn("Data.summarize")(function* (call, input) {
          const sink = yield* AckSink;
          const { head, rows } = yield* journal.since(call.principal.id, input.where.seq.$gt);
          const counts = new Map<string, number>();
          for (const row of rows) {
            const scopes = scopesOf(row.module, row.fact);
            if (Result.isFailure(scopes))
              return yield* new StoreFailed({ message: scopes.failure });
            for (const scope of scopes.success) counts.set(scope, (counts.get(scope) ?? 0) + 1);
          }
          sink.record({ head });
          return {
            items: [...counts]
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([scope, count]) => ({ scope, count })),
          };
        }),
        "exports.create": Effect.fn("Data.exportsCreate")(function* (call, input) {
          return yield* services(createExport(call.principal.id, input.id));
        }),
        "exports.get": Effect.fn("Data.exportsGet")(function* (call, input) {
          return yield* services(
            Effect.gen(function* () {
              return yield* exportView(yield* findExport(call.principal.id, input.id));
            }),
          );
        }),
        "imports.get": Effect.fn("Data.importsGet")(function* (call, input) {
          return yield* services(
            Effect.gen(function* () {
              return yield* importView(yield* findImport(call.principal.id, input.id));
            }),
          );
        }),
        "imports.apply": Effect.fn("Data.importsApply")(function* (call, input) {
          return yield* services(applyImport(call.principal.id, input));
        }),
        "imports.delete": Effect.fn("Data.importsDelete")(function* (call, input) {
          return yield* services(closeImport(call.principal.id, input.id));
        }),
      });
    }),
  ),
});
