/**
 * The photos of an export as a zip the device makes and reads (ADR 0014 decision 4: the server does not zip). `fflate`
 * writes the entries stored, not compressed (`ZipPassThrough`): a JPEG is already compressed, so deflating it would cost
 * time and save nothing. It reads a zip by its directory, one entry at a time. It has no dependency and a few kilobytes
 * of code, and works the same in iOS Safari and Chrome since it uses no browser API but typed arrays.
 *
 * One zip is held in memory while it is made, so it has a size at which the next photo starts another file
 * (`PACK_MAX_BYTES`): a library of years does not fit in one file on a phone. `fitsPack` is that rule.
 */
import { Effect } from "effect";
import { unzipSync, Zip, ZipPassThrough } from "fflate";
import { runBrowser, tryPromise } from "../runtime/index.ts";

/**
 * The most a zip holds, in bytes. The pictures wait as `Blob`s while the archive is written into one more, so a few times
 * this is in use at the peak (about 192 MB): a phone's browser tab has less room than a computer's, and a library of
 * years is far more than that. A zip over 4 GB needs the format's 64-bit fields, which not every program reads; this
 * stays far from it.
 * [INFERENCE: chosen from how the browsers hold a `Blob`, not measured on a phone: ADR 0014 leaves that to the first
 * export on both of the installed apps. Another value is a change of this line and of `test/zip.test.ts`.]
 */
export const PACK_MAX_BYTES = 64 * 1024 * 1024;

/** What an entry costs beyond its bytes: its local header, its place in the directory and its name. */
export const PACK_ENTRY_OVERHEAD = 256;

/** The bytes an entry of `size` adds to a zip. */
export const packedSize = (size: number): number => size + PACK_ENTRY_OVERHEAD;

/**
 * Whether a picture of `size` bytes goes in the zip that holds `used` bytes already. A zip always takes its first entry,
 * so a picture larger than the whole limit is a file of its own and never stops the export.
 */
export const fitsPack = (used: number, size: number, max: number = PACK_MAX_BYTES): boolean =>
  used === 0 || used + packedSize(size) <= max;

export interface PackEntry {
  /** The path in the zip: `photos/pho_….jpg`, the name the bundle's list of photos gives. */
  readonly name: string;
  readonly file: Blob;
}

/** What waits to be a `Blob` is gathered in pieces of about this size, so the pieces of a large zip are not all arrays at once. */
const PIECE_BYTES = 8 * 1024 * 1024;

/**
 * A `Blob` takes no view of shared memory: fflate's bytes are views of ordinary buffers and go in as they are, any other
 * would be copied. Told by the buffer's tag: `SharedArrayBuffer` is not there on every page, and a buffer of another
 * realm is one all the same.
 */
const isOfArrayBuffer = (bytes: Uint8Array): bytes is Uint8Array<ArrayBuffer> =>
  Object.prototype.toString.call(bytes.buffer) === "[object ArrayBuffer]";

/** The zip of `entries`, stored. */
export const zipOf = (entries: ReadonlyArray<PackEntry>, modified: Date): Promise<Blob> =>
  runBrowser(
    Effect.gen(function* () {
      const pieces: Array<Blob> = [];
      let waiting: Array<Uint8Array<ArrayBuffer>> = [];
      let waitingBytes = 0;
      let failed: unknown;
      let finished: Blob | undefined;
      const zip = new Zip((error, chunk, final) => {
        if (error !== null) {
          failed = error;
          return;
        }
        waiting.push(isOfArrayBuffer(chunk) ? chunk : new Uint8Array(chunk));
        waitingBytes += chunk.length;
        if (final || waitingBytes >= PIECE_BYTES) {
          pieces.push(new Blob(waiting));
          waiting = [];
          waitingBytes = 0;
        }
        if (final) finished = new Blob(pieces, { type: "application/zip" });
      });
      for (const entry of entries) {
        const buffer = yield* tryPromise(() => entry.file.arrayBuffer()).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        );
        const file = new ZipPassThrough(entry.name);
        file.mtime = modified;
        zip.add(file);
        file.push(new Uint8Array(buffer), true);
        if (failed !== undefined) return yield* Effect.die(failed);
      }
      zip.end();
      if (failed !== undefined) return yield* Effect.die(failed);
      return finished ?? new Blob(pieces, { type: "application/zip" });
    }),
  );

/** `photos/pho_….jpg`, or the same under another folder (a zip a program wrote again keeps the name of the file). */
const PHOTO_ENTRY = /(?:^|\/)(pho_[0-9a-f-]{36})\.jpe?g$/i;

/** A pack of photos that was opened: the ids it holds, and each one's file. */
export interface OpenedPack {
  readonly ids: ReadonlyArray<string>;
  readonly read: (id: string) => Blob;
}

/** Opens a zip of photos: its directory is read, the pictures are not until asked for. A zip that cannot be read throws. */
export const openPack = (pack: Blob): Promise<OpenedPack> =>
  runBrowser(
    Effect.gen(function* () {
      const buffer = yield* tryPromise(() => pack.arrayBuffer()).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      );
      const bytes = new Uint8Array(buffer);
      const names = new Map<string, string>();
      unzipSync(bytes, {
        filter: (entry) => {
          const id = PHOTO_ENTRY.exec(entry.name)?.[1];
          if (id !== undefined) names.set(id, entry.name);
          return false;
        },
      });
      return {
        ids: [...names.keys()],
        read: (id) => {
          const name = names.get(id);
          if (name === undefined) throw new Error(`the zip has no photo ${id}`);
          const found = unzipSync(bytes, { filter: (entry) => entry.name === name })[name];
          if (found === undefined) throw new Error(`the zip has no photo ${id}`);
          return new Blob([isOfArrayBuffer(found) ? found : new Uint8Array(found)], {
            type: "image/jpeg",
          });
        },
      };
    }),
  );
