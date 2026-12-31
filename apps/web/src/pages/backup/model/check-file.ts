import { BUNDLE_FORMAT } from "@nabom/domain";
import { Effect, Result, Schema } from "effect";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { telemetry } from "~/shared/telemetry/index.ts";
import { isUnreadableFile } from "./failures.ts";

/**
 * The largest file a preview reads in one request: the server's own limit (`PREVIEW_MAX_BYTES` in
 * `packages/application/src/data/jobs.ts`, 1.5 MB). A larger one is refused here, before it is sent.
 */
export const IMPORT_MAX_BYTES = 1_500_000;

/** Why a file is not one that is sent: it is larger than a preview reads, it is not a bundle of this app, or it cannot be read. */
export type Refusal = "tooLarge" | "format" | "unreadable";

export type Checked =
  | { readonly kind: "ok"; readonly text: string }
  | { readonly kind: "refused"; readonly reason: Refusal };

const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown));
const hasFormat = Schema.is(Schema.Struct({ format: Schema.Literal(BUNDLE_FORMAT) }));

/**
 * Looks at a chosen file before anything is sent: a file the server would refuse is never uploaded (nothing is kept of
 * it anywhere), and the person is told why on the device. The server checks the same again, with the records.
 */
export const checkBundleFile = (file: Blob): Promise<Checked> =>
  runBrowser(
    Effect.gen(function* () {
      if (file.size > IMPORT_MAX_BYTES) return { kind: "refused", reason: "tooLarge" } as const;
      const text = yield* tryPromise(() => file.text());
      const json = decodeJson(text);
      if (Result.isFailure(json)) return { kind: "refused", reason: "unreadable" } as const;
      return hasFormat(json.success)
        ? ({ kind: "ok", text } as const)
        : ({ kind: "refused", reason: "format" } as const);
    }).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) =>
        Effect.sync((): Checked => {
          if (!isUnreadableFile(cause)) telemetry.exception(cause, { failure: "import-file" });
          return { kind: "refused", reason: "unreadable" };
        }),
      ),
    ),
  );
