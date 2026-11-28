/** The state the mock keeps for the `data` plugin. Types only: `types.ts` imports this, so it imports nothing of the mock. */
import type { Import } from "@nabom/contract";

/** An export the person asked for: made in a few seconds, as the server makes it in steps (`readyAt` is when it can be received). */
export interface ExportRow {
  id: string;
  state: "pending" | "ready" | "failed";
  createdAt: number;
  readyAt: number;
  reason?: string;
}

/** A file's preview and, once asked for, its restore. The records to add wait apart (`imports.ts`), not in `localStorage`'s one key. */
export interface ImportRow {
  id: string;
  state: Import["state"];
  planDigest: string;
  bundleOwner: string;
  exportedAt: string;
  range?: { from: string; to: string };
  adds: Import["adds"];
  alreadyThere: number;
  notEntered: Array<{ reason: string; count: number }>;
  /** How many steps the restore has (the server writes 25 records at a step). */
  chunks: number;
  expiresAt: number;
  /** When the restore was asked for, and the day it was asked on. */
  startedAt?: number;
  today?: string;
  /** What the restore did, kept when it ends. */
  applied?: {
    added: number;
    alreadyThere: number;
    notEntered: Array<{ reason: string; count: number }>;
  };
  reason?: string;
}

export interface DataMock {
  exports: ExportRow[];
  imports: ImportRow[];
}

export const emptyData = (): DataMock => ({ exports: [], imports: [] });
