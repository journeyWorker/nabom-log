import { BUNDLE_FORMAT } from "@nabom/domain";
import { Result, Schema } from "effect";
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
export const checkBundleFile = async (file: Blob): Promise<Checked> => {
  if (file.size > IMPORT_MAX_BYTES) return { kind: "refused", reason: "tooLarge" };
  let text: string;
  try {
    text = await file.text();
  } catch (error) {
    if (!isUnreadableFile(error)) telemetry.exception(error, { failure: "import-file" });
    return { kind: "refused", reason: "unreadable" };
  }
  const json = decodeJson(text);
  if (Result.isFailure(json)) return { kind: "refused", reason: "unreadable" };
  return hasFormat(json.success) ? { kind: "ok", text } : { kind: "refused", reason: "format" };
};
