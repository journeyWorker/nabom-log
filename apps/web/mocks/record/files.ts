/**
 * The two routes of the photos that carry a file, not JSON (`apps/api/src/edge-http/photo-files.ts`): `POST /v1/photos`
 * (multipart: `id`, `image`, `thumbnail`, their SHA-256) checks the bytes as the server does (`checkJpeg`, the sizes)
 * and keeps them; `GET /v1/photos/{id}/image|thumbnail` gives a file to its owner and to nobody else, as an envelope
 * when it cannot.
 */
import { checkJpeg, PHOTO_MAX_BYTES, PhotoId, THUMBNAIL_MAX_BYTES } from "@nabom/domain";
import { Schema } from "effect";
import { delay, http, HttpResponse, type HttpHandler } from "msw";
import { todayOf } from "../../src/shared/lib/dates.ts";
import { failure, ok } from "../envelope.ts";
import { currentScenario } from "../scenario.ts";
import { getState, save } from "../store.ts";
import { findPhotoFile, keepPhotoFile } from "./photos.ts";

const isPhotoId = Schema.is(PhotoId);

/** What the scenario and the session do to a request before the route sees it. */
const gate = async (isWrite: boolean): Promise<Response | undefined> => {
  const scenario = currentScenario();
  /* the connection is down: a photo's file ends as every request does with no network (`serve` in `handlers.ts`) */
  if (scenario === "offline") return HttpResponse.error();
  if (scenario === "slow") await delay(1500);
  if (getState(todayOf()).session === "none")
    return failure({ code: "AUTH_REQUIRED", message: "sign in first" });
  if (scenario === "revoked")
    return failure({ code: "MEMBER_DENIED", message: "the invite was withdrawn" });
  if (isWrite && scenario === "unsupported")
    return failure({ code: "CLIENT_UNSUPPORTED", message: "this app is out of date" });
  return undefined;
};

const hex = (digest: ArrayBuffer): string =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

const sha256Of = async (bytes: Uint8Array): Promise<string> =>
  hex(await crypto.subtle.digest("SHA-256", bytes as BufferSource));

const refusal = (name: string, bytes: Uint8Array, max: number): Response | undefined => {
  if (bytes.length > max)
    return failure({ code: "PHOTO_TOO_LARGE", message: `the ${name} is larger than ${max} bytes` });
  const verdict = checkJpeg(bytes);
  if (verdict === "not-jpeg")
    return failure({ code: "PHOTO_INVALID", message: `the ${name} is not a JPEG` });
  if (verdict === "has-metadata")
    return failure({
      code: "PHOTO_INVALID",
      message: `the ${name} carries metadata (Exif, XMP or IPTC): re-encode it on the device`,
    });
  return undefined;
};

const fileOf = async (form: FormData, name: string): Promise<Uint8Array | undefined> => {
  const part = form.get(name);
  return typeof part === "string" || part === null
    ? undefined
    : new Uint8Array(await part.arrayBuffer());
};

const upload = async (request: Request): Promise<Response> => {
  const gated = await gate(true);
  if (gated !== undefined) return gated;
  if (currentScenario() === "reject")
    return failure({ code: "PHOTO_INVALID", message: "the server did not accept the photo" });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failure({ code: "INPUT_INVALID", message: "the body is not multipart/form-data" });
  }
  const id = form.get("id");
  if (typeof id !== "string" || !isPhotoId(id))
    return failure({
      code: "INPUT_INVALID",
      message: "the photo id is pho_ and a UUIDv7",
      field: "/id",
    });
  const image = await fileOf(form, "image");
  const thumbnail = await fileOf(form, "thumbnail");
  if (image === undefined)
    return failure({ code: "INPUT_INVALID", message: "image is a file", field: "/image" });
  if (thumbnail === undefined)
    return failure({ code: "INPUT_INVALID", message: "thumbnail is a file", field: "/thumbnail" });
  const refused =
    refusal("image", image, PHOTO_MAX_BYTES) ??
    refusal("thumbnail", thumbnail, THUMBNAIL_MAX_BYTES);
  if (refused !== undefined) return refused;
  const imageSha256 = await sha256Of(image);
  const thumbnailSha256 = await sha256Of(thumbnail);
  const sent = { image: form.get("imageSha256"), thumbnail: form.get("thumbnailSha256") };
  if (
    (typeof sent.image === "string" && sent.image.toLowerCase() !== imageSha256) ||
    (typeof sent.thumbnail === "string" && sent.thumbnail.toLowerCase() !== thumbnailSha256)
  )
    return failure({
      code: "PHOTO_INVALID",
      message: "the SHA-256 sent is not the file's: it broke on the way",
    });
  const state = getState(todayOf());
  if (state.record.uploads.includes(id)) {
    const known = await findPhotoFile(id);
    return known?.imageSha256 === imageSha256 && known.thumbnailSha256 === thumbnailSha256
      ? ok({ id })
      : failure({
          code: "PHOTO_CONFLICT",
          message: "a different file was already uploaded under this id",
        });
  }
  await keepPhotoFile({ id, image, thumbnail, imageSha256, thumbnailSha256 });
  state.record.uploads.push(id);
  save();
  return ok({ id });
};

/** The drawing a seeded photo has for a file: a soft field of circles in a hue its id picks. */
const drawingOf = (id: string): Response => {
  const hue = Array.from(id).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7);
  const shade = (turn: number, light: number): string => `hsl(${(hue + turn) % 360} 45% ${light}%)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${shade(0, 86)}"/><circle cx="110" cy="120" r="90" fill="${shade(40, 76)}"/><circle cx="270" cy="170" r="110" fill="${shade(80, 70)}"/><circle cx="330" cy="70" r="40" fill="${shade(200, 82)}"/></svg>`;
  return new HttpResponse(svg, {
    headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=60" },
  });
};

const open =
  (variant: "image" | "thumbnail") => async (context: { params: Record<string, unknown> }) => {
    const gated = await gate(false);
    if (gated !== undefined) return gated;
    const id = String(context.params["id"]);
    const state = getState(todayOf());
    if (!state.record.uploads.includes(id))
      return failure({ code: "PHOTO_NOT_FOUND", message: `you have uploaded no photo ${id}` });
    const file = await findPhotoFile(id);
    if (file === undefined) return drawingOf(id);
    return new HttpResponse(variant === "image" ? file.image : file.thumbnail, {
      headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=60" },
    });
  };

export const photoHandlers: ReadonlyArray<HttpHandler> = [
  http.post("*/v1/photos", ({ request }) => upload(request)),
  http.get("*/v1/photos/:id/image", open("image")),
  http.get("*/v1/photos/:id/thumbnail", open("thumbnail")),
];
