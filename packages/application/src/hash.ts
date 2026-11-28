import { StoreFailed } from "@nabom/kernel";
import { Effect } from "effect";

const hex = (digest: ArrayBuffer): string =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** The SHA-256 of bytes as lowercase hex: the runtime's own, which is native code and costs no CPU a Worker would miss. */
export const sha256Hex = (bytes: Uint8Array) =>
  Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", bytes),
    catch: (error) =>
      new StoreFailed({
        message: `hash a file: ${error instanceof Error ? error.message : String(error)}`,
      }),
  }).pipe(Effect.map(hex));
