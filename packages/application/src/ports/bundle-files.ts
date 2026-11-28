import type {
  ExportNotFound,
  Import,
  ImportConflict,
  ImportInvalid,
  ImportTooLarge,
} from "@nabom/contract";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";
import type { BlobBody } from "./blobs.ts";

export interface BundleFilesShape {
  /** Reads a file the person chose and previews it: what it would add, nothing changed. */
  readonly preview: (
    owner: string,
    id: string,
    text: string,
  ) => Effect.Effect<Import, ImportInvalid | ImportTooLarge | ImportConflict | StoreFailed>;
  /** The bundle of a ready export as one stream. */
  readonly bundle: (
    owner: string,
    id: string,
  ) => Effect.Effect<BlobBody, ExportNotFound | StoreFailed>;
  /** One of the calendar files of a ready export. */
  readonly calendar: (
    owner: string,
    id: string,
    kind: "calendar" | "someday",
  ) => Effect.Effect<BlobBody, ExportNotFound | StoreFailed>;
}

/** The files of the `data` plugin, which pass the edge as bytes and not as operations of the port (ADR 0010, 0014). */
export class BundleFiles extends Context.Service<BundleFiles, BundleFilesShape>()(
  "@nabom/application/ports/bundle-files/BundleFiles",
) {}
