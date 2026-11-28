/**
 * The routes that carry a file, not an operation of the contract: a file received (`GET /v1/exports/{id}/bundle`, the
 * calendar files, `GET /v1/photos/{id}/image`) and a file sent (`POST /v1/imports?id=…`, the chosen bundle as the body).
 * They answer as every route does when they cannot (the failure envelope), and say the same things about the session and
 * the connection as `call.ts`, which is why they live next to it: a refusal is an `ApiError`, a connection that does not
 * answer is a `NetworkError`, and a login that ended is heard once (`session-end.ts`).
 */
import { CONTRACT_HEADER, CONTRACT_VERSION, type ErrorBody, type HttpMeta } from "@nabom/contract";
import { ApiError, NetworkError, rememberError } from "./errors.ts";
import { beforeRequest, reportFailure } from "./session-end.ts";

interface FailureEnvelope {
  readonly ok: false;
  readonly error: ErrorBody;
  readonly meta: HttpMeta;
}

type Envelope = FailureEnvelope | { readonly ok: true; readonly data: unknown };

const isEnvelope = (value: unknown): value is Envelope =>
  typeof value === "object" && value !== null && "ok" in value && "meta" in value;

/** A request that went out; a connection that does not answer is a `NetworkError`, a call that was stopped stays as it was. */
const send = async (
  method: string,
  path: string,
  init: RequestInit & { readonly signal?: AbortSignal },
): Promise<Response> => {
  await beforeRequest();
  try {
    const headers = new Headers(init.headers);
    headers.set(CONTRACT_HEADER, String(CONTRACT_VERSION));
    return await fetch(path, { ...init, headers, method, credentials: "same-origin" });
  } catch (cause) {
    if (init.signal?.aborted === true) throw cause;
    throw new NetworkError({ cause });
  }
};

/** What the answer says, or a connection that gave no answer a screen can read. */
const envelopeOf = async (response: Response): Promise<Envelope> => {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new NetworkError();
  }
  if (!isEnvelope(body)) throw new NetworkError();
  return body;
};

/** The refusal an answer is: its code, remembered and, when it ends the login, heard once. */
const refusalOf = (body: FailureEnvelope, status: number): ApiError => {
  const error = new ApiError(body.error, status, body.meta.requestId);
  rememberError(error);
  reportFailure(error);
  return error;
};

/** A file the server gives to its owner: its bytes, or the failure it answered with. `signal` stops the transfer. */
export const download = async (path: string, signal?: AbortSignal): Promise<Blob> => {
  const response = await send("GET", path, signal === undefined ? {} : { signal });
  if (!response.ok) {
    const body = await envelopeOf(response);
    throw body.ok ? new NetworkError() : refusalOf(body, response.status);
  }
  try {
    return await response.blob();
  } catch (cause) {
    if (signal?.aborted === true) throw cause;
    throw new NetworkError({ cause });
  }
};

/** A text sent as the body, as JSON; the answer is the envelope's `data`. */
export const uploadJson = async (path: string, text: string): Promise<unknown> => {
  const response = await send("POST", path, {
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: text,
  });
  const body = await envelopeOf(response);
  if (body.ok) return body.data;
  throw refusalOf(body, response.status);
};

const hex = (digest: ArrayBuffer): string =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

const sha256Of = async (blob: Blob): Promise<string> =>
  hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));

/** The files of a photo as the server's route takes them (`POST /v1/photos`): `id`, `image`, `thumbnail` and their SHA-256. */
export const photoForm = async (
  id: string,
  files: { readonly image: Blob; readonly thumbnail: Blob },
): Promise<FormData> => {
  const form = new FormData();
  form.set("id", id);
  form.set("image", files.image, "image.jpg");
  form.set("thumbnail", files.thumbnail, "thumbnail.jpg");
  form.set("imageSha256", await sha256Of(files.image));
  form.set("thumbnailSha256", await sha256Of(files.thumbnail));
  return form;
};
