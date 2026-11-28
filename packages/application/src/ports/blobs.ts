import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

/** A file as the store gives it back: its bytes as a stream, and how many there are. */
export interface BlobBody {
  readonly body: ReadableStream<Uint8Array>;
  readonly size: number;
}

export interface BlobsShape {
  /** Writes the bytes under the key (a key written again is replaced); the store refuses them if their SHA-256 is not `sha256` (hex). */
  readonly put: (
    key: string,
    bytes: Uint8Array,
    options: { readonly sha256: string; readonly contentType: string },
  ) => Effect.Effect<void, StoreFailed>;
  /** The keys that begin with `prefix`, all of them. */
  readonly list: (prefix: string) => Effect.Effect<ReadonlyArray<string>, StoreFailed>;
  /** Takes the file away; a key with no file is as it should be. */
  readonly delete: (key: string) => Effect.Effect<void, StoreFailed>;
  /** The file under the key, or nothing. */
  readonly get: (key: string) => Effect.Effect<BlobBody | undefined, StoreFailed>;
}

/** Private files: nothing here has an address a person without a login can open. Needed by `record` for photos. */
export class Blobs extends Context.Service<Blobs, BlobsShape>()("@nabom/application/ports/blobs") {}
