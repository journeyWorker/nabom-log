import { Effect, Layer } from "effect";
import { Blobs } from "../ports/blobs.ts";
import { BundleFiles } from "../ports/bundle-files.ts";
import { DataStore } from "../ports/data-store.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { openBundle, openCalendar } from "./exports.ts";
import { previewImport } from "./imports.ts";

/** The bundle and the calendar files go out, and a chosen file comes in, through the private store and the person's own jobs. */
export const BundleFilesService: Layer.Layer<BundleFiles, never, DataStore | Blobs | JobStarter> =
  Layer.effect(
    BundleFiles,
    Effect.gen(function* () {
      const store = yield* DataStore;
      const blobs = yield* Blobs;
      const starter = yield* JobStarter;
      const provide = <A, E>(effect: Effect.Effect<A, E, DataStore | Blobs | JobStarter>) =>
        effect.pipe(
          Effect.provideService(DataStore, store),
          Effect.provideService(Blobs, blobs),
          Effect.provideService(JobStarter, starter),
        );
      return BundleFiles.of({
        preview: Effect.fn("BundleFiles.preview")(function* (owner, id, text) {
          return yield* provide(previewImport(owner, id, text));
        }),
        bundle: Effect.fn("BundleFiles.bundle")(function* (owner, id) {
          return yield* provide(openBundle(owner, id));
        }),
        calendar: Effect.fn("BundleFiles.calendar")(function* (owner, id, kind) {
          return yield* provide(openCalendar(owner, id, kind));
        }),
      });
    }),
  );
