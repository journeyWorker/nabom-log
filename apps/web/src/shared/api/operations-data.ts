/**
 * The operations of the `data` plugin the web sends: an export (asked for, read, and received as files) and a restore
 * (a chosen file previewed, applied, or closed). The inputs are the contract's own types (`import type`); the paths
 * follow its routes (ADR 0003, 0014), and `test/backup-operations.test.ts` holds each to them.
 *
 * None of them is a write of the outbox. An export and a restore are asked for by a person who sees the answer: with no
 * connection they cannot begin, they are not kept to be sent later (`WRITE_OPERATIONS` has none of them). The files are
 * not operations of the contract: the bundle, the two calendar files and the preview's upload are routes of their own.
 */
import { Export, Import, type ApplyImport } from "@nabom/contract";
import { asText, read, write } from "./operation.ts";

export type { Export, Import };

type Id = { readonly id: string };

export const exportsGet = read<Id, Export>(
  "exports.get",
  "GET",
  (input) => `/v1/exports/${asText(input.id)}`,
  Export,
);
export const importsGet = read<Id, Import>(
  "imports.get",
  "GET",
  (input) => `/v1/imports/${asText(input.id)}`,
  Import,
);

export const DATA_WRITES = {
  "exports.create": write<Id>(
    "exports.create",
    "POST",
    () => "/v1/exports",
    (input) => input,
  ),
  "imports.apply": write<ApplyImport>(
    "imports.apply",
    "POST",
    (input) => `/v1/imports/${asText(input.id)}/apply`,
    ({ planDigest, confirmOtherAccount, today }) => ({ planDigest, confirmOtherAccount, today }),
  ),
  "imports.delete": write<Id>(
    "imports.delete",
    "DELETE",
    (input) => `/v1/imports/${asText(input.id)}`,
  ),
} as const;

/** The three files of a ready export: the bundle (JSON), and the calendar and someday files (iCalendar). */
export type ExportFile = "bundle" | "calendar" | "someday";

/** `GET /v1/exports/{id}/bundle|calendar|someday`: the file to its owner, by the session cookie. */
export const exportFilePath = (id: string, file: ExportFile): string => `/v1/exports/${id}/${file}`;

/** `POST /v1/imports?id=imp_…`: the bundle the person chose is the body; the answer is its preview (an `Import`). */
export const importUploadPath = (id: string): string => `/v1/imports?id=${id}`;
