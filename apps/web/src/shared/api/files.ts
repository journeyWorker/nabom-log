/**
 * The routes that carry a file, not an operation of the contract: a file received (`GET /v1/exports/{id}/bundle`, the
 * calendar files, `GET /v1/photos/{id}/image`) and a file sent (`POST /v1/imports?id=…`, the chosen bundle as the body).
 * They answer as every route does when they cannot (the failure envelope), and say the same things about the session and
 * the connection as `call.ts`, which is why they live next to it: a refusal is an `ApiError`, a connection that does not
 * answer is a `NetworkError`, and a login that ended is heard once (`session-end.ts`).
 */
import type { ErrorBody, HttpMeta } from "@nabom/contract";
import { clientHeaders } from "../telemetry/client-tag.ts";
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

/** How long a file transfer waits for the server's answer (its headers) before it gives up: the connection did not carry it. */
const ANSWER_MS = 30_000;
/** The least a line is taken to carry, in bytes for each second: past `ANSWER_MS` a body is given the time it would take at this rate (50 KB/s, a poor mobile line). */
const SLOWEST_BYTES_PER_SECOND = 50 * 1024;
/** What a body of unknown length (no `Content-Length`) is taken to be, for the time it is given. */
const UNKNOWN_BYTES = 16 * 1024 * 1024;

/** The time a body of `bytes` is given: the wait for an answer, and what the size needs at the slowest line. */
const bodyMs = (bytes: number): number =>
  ANSWER_MS + Math.ceil((bytes / SLOWEST_BYTES_PER_SECOND) * 1000);

/**
 * A transfer's own signal: it ends when the timer `arm` runs out, or when the caller's `signal` does (a person who
 * stopped it). `stoppedByCaller` tells the two apart: a stop stays what it was, a timer that ran out is a connection
 * that did not carry the file (`NetworkError`).
 */
const guarded = (caller: AbortSignal | undefined) => {
  const own = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const follow = (): void => own.abort(caller?.reason);
  if (caller?.aborted === true) follow();
  else caller?.addEventListener("abort", follow, { once: true });
  return {
    signal: own.signal,
    arm: (ms: number): void => {
      clearTimeout(timer);
      timer = setTimeout(
        () => own.abort(new DOMException("the server did not answer in time", "TimeoutError")),
        ms,
      );
    },
    stoppedByCaller: (): boolean => caller?.aborted === true,
    release: (): void => {
      clearTimeout(timer);
      caller?.removeEventListener("abort", follow);
    },
  };
};

type Guard = ReturnType<typeof guarded>;

/** A request that went out; a connection that does not answer is a `NetworkError`, a call that the caller stopped stays as it was. */
const send = async (
  method: string,
  path: string,
  init: RequestInit,
  transfer: Guard,
  waitMs: number = ANSWER_MS,
): Promise<Response> => {
  await beforeRequest();
  try {
    const headers = new Headers(init.headers);
    clientHeaders(headers);
    transfer.arm(waitMs);
    return await fetch(path, {
      ...init,
      headers,
      method,
      credentials: "same-origin",
      signal: transfer.signal,
    });
  } catch (cause) {
    if (transfer.stoppedByCaller()) throw cause;
    throw new NetworkError({ cause });
  }
};

/** What the answer says, or a connection that gave no answer a screen can read. */
const envelopeOf = async (response: Response): Promise<Envelope> => {
  let body: unknown;
  try {
    body = await response.json();
  } catch (cause) {
    throw new NetworkError({ cause });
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

/**
 * A file the server gives to its owner: its bytes, or the failure it answered with. `signal` stops the transfer. It
 * ends in any case: the answer is waited for `ANSWER_MS`, and the body for the time its size needs at the slowest line
 * (`Content-Length`).
 */
export const download = async (path: string, signal?: AbortSignal): Promise<Blob> => {
  const transfer = guarded(signal);
  try {
    const response = await send("GET", path, {}, transfer);
    if (!response.ok) {
      const body = await envelopeOf(response);
      throw body.ok ? new NetworkError() : refusalOf(body, response.status);
    }
    const length = Number(response.headers.get("content-length"));
    transfer.arm(bodyMs(Number.isFinite(length) && length > 0 ? length : UNKNOWN_BYTES));
    try {
      return await response.blob();
    } catch (cause) {
      if (transfer.stoppedByCaller()) throw cause;
      throw new NetworkError({ cause });
    }
  } finally {
    transfer.release();
  }
};

/** A text sent as the body, as JSON; the answer is the envelope's `data`. It ends as `download` does, the time its size needs included. */
export const uploadJson = async (path: string, text: string): Promise<unknown> => {
  const transfer = guarded(undefined);
  try {
    const response = await send(
      "POST",
      path,
      {
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: text,
      },
      transfer,
      // the body goes up before the answer comes: the time the size needs is in the wait
      bodyMs(text.length),
    );
    const body = await envelopeOf(response);
    if (body.ok) return body.data;
    throw refusalOf(body, response.status);
  } finally {
    transfer.release();
  }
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
