import { m, type Say, type SayCount } from "~/shared/i18n/index.ts";
import type { Import } from "~/shared/api/index.ts";
import { Button } from "~/shared/ui/index.ts";
import type { PhotoTally } from "../model/restore-photos.ts";
import { NotEntered } from "./not-entered.tsx";
import { PhotoPick } from "./photo-pick.tsx";
import { ProgressLine } from "./progress-line.tsx";

/** Why photos were left, by the tally's count: the words with no count (when it is the only reason) and with it. */
const LEFT = [
  [
    "unreadable",
    m.backup_import_photo_reason_unreadable,
    m.backup_import_photo_reason_count_unreadable,
  ],
  ["refused", m.backup_import_photo_reason_refused, m.backup_import_photo_reason_count_refused],
  ["network", m.backup_import_photo_reason_network, m.backup_import_photo_reason_count_network],
] as const satisfies ReadonlyArray<readonly [keyof PhotoTally, Say, SayCount]>;

/**
 * The end: how many records were added, how many were already there, how many did not come in and why. The photos of a
 * pack go up after it, counted as they go. When some did not, the title says how many with the records as added, one
 * line says why (with the count of each reason only when there are several) and the button is the way to mend it: the
 * pack chosen again for photos it could not read, the same pack sent again for the ones the connection cut off. The
 * records are whole either way.
 */
export function ResultView({
  result,
  hasPhotos,
  pack,
  packError,
  tally,
  sending,
  online,
  onPickPack,
  onRetryPhotos,
  onClose,
}: {
  readonly result: NonNullable<Import["result"]>;
  /** The file had photo records: a pack can be chosen for them. */
  readonly hasPhotos: boolean;
  readonly pack: { readonly name: string; readonly count: number } | undefined;
  readonly packError: boolean;
  readonly tally: PhotoTally | undefined;
  readonly sending: boolean;
  readonly online: boolean;
  readonly onPickPack: (file: File) => void;
  readonly onRetryPhotos: () => void;
  readonly onClose: () => void;
}) {
  const left = tally === undefined ? 0 : tally.unreadable + tally.refused + tally.network;
  const sent = tally !== undefined && !sending;
  const reasons = tally === undefined ? [] : LEFT.filter(([key]) => tally[key] > 0);
  return (
    <div className="flex flex-col gap-4">
      <h2 role="status" className="text-title font-bold">
        {sent && left > 0
          ? m.backup_import_done_photos_left_title({ count: left })
          : m.backup_import_done_title()}
      </h2>
      <ul className="tabular divide-y divide-border overflow-hidden rounded-surface border border-border bg-card">
        <li className="flex min-h-row items-center px-4 text-body">
          {m.backup_import_added({ count: result.added })}
        </li>
        <li className="flex min-h-row items-center px-4 text-body">
          {m.backup_import_already_there({ count: result.alreadyThere })}
        </li>
      </ul>
      <NotEntered counts={result.notEntered} />
      {hasPhotos && tally === undefined && (
        <PhotoPick chosen={pack} error={packError} disabled={sending} onPick={onPickPack} />
      )}
      {sending && tally !== undefined && (
        <ProgressLine
          label={m.backup_import_photos_uploading({
            done: tally.uploaded + tally.already + left,
            total: tally.total,
          })}
          done={tally.uploaded + tally.already + left}
          total={tally.total}
        />
      )}
      {sent && (tally.uploaded + tally.already > 0 || left > 0) && (
        <section role="status" className="flex flex-col gap-1 text-body">
          {tally.uploaded + tally.already > 0 && (
            <p className="tabular">
              {m.backup_import_photos_uploaded({ count: tally.uploaded + tally.already })}
            </p>
          )}
          {reasons.map(([key, plain, counted]) => (
            <p key={key} className="tabular text-label text-muted-foreground">
              {reasons.length === 1 ? plain() : counted({ count: tally[key] })}
            </p>
          ))}
        </section>
      )}
      {sent && tally.unreadable > 0 && (
        <PhotoPick again chosen={pack} error={packError} disabled={false} onPick={onPickPack} />
      )}
      {sent && tally.network > 0 && (
        <Button
          size="touch"
          variant="outline"
          className="w-full"
          disabled={!online}
          onClick={onRetryPhotos}
        >
          {m.backup_import_photos_retry()}
        </Button>
      )}
      <Button
        size="touch"
        variant="outline"
        className="w-full"
        disabled={sending}
        onClick={onClose}
      >
        {m.backup_import_close()}
      </Button>
    </div>
  );
}
