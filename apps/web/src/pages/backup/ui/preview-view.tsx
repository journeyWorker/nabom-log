import { DateTime } from "effect";
import { useId, useState } from "react";
import type { Import } from "~/shared/api/index.ts";
import { m, type Say, type SayCount } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  FieldLabel,
  Item,
  RoundCheck,
} from "~/shared/ui/index.ts";
import { whenOf } from "../model/format.ts";
import type { Problem } from "../model/use-import.ts";
import { NotEntered } from "./not-entered.tsx";
import { PhotoPick } from "./photo-pick.tsx";
import { OfflineLine } from "./start-button.tsx";

const KINDS = [
  ["plans", m.backup_import_kind_plans],
  ["routines", m.backup_import_kind_routines],
  ["stickers", m.backup_import_kind_stickers],
  ["emotions", m.backup_import_kind_emotions],
  ["diaries", m.backup_import_kind_diaries],
  ["memos", m.backup_import_kind_memos],
  ["photos", m.backup_import_kind_photos],
] as const satisfies ReadonlyArray<readonly [keyof Import["adds"], SayCount]>;

export const PROBLEMS = {
  busy: m.backup_import_busy,
  digest: m.backup_import_digest,
  applyError: m.backup_import_apply_error,
  closeError: m.backup_import_close_error,
} as const satisfies Record<Problem, Say>;

/**
 * The preview: what the file would add, by kind, its days, how many records are already there and how many cannot come
 * in and why. Counts and days only, never a title or a text. A file of another account says so at the top, with when it
 * was made, and `가져오기` waits for the person to confirm that it is added to their own records. `가져오기` asks once more
 * (it cannot be undone); `닫기` closes the preview with no question and nothing changes.
 */
export function PreviewView({
  preview,
  online,
  asking,
  problem,
  pack,
  packError,
  onPickPack,
  onRestore,
  onClose,
}: {
  readonly preview: Import;
  readonly online: boolean;
  readonly asking: boolean;
  readonly problem: Problem | undefined;
  readonly pack: { readonly name: string; readonly count: number } | undefined;
  readonly packError: boolean;
  readonly onPickPack: (file: File) => void;
  readonly onRestore: (confirmOtherAccount: boolean) => void;
  readonly onClose: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [sure, setSure] = useState(false);
  const checkId = useId();
  const labelId = `${checkId}-label`;
  const other = preview.otherAccount;
  const nothing = preview.adds.records === 0;
  const blocked = !online
    ? undefined
    : nothing
      ? m.backup_import_nothing_to_add_reason
      : other && !confirmed
        ? m.backup_import_other_account_needed
        : undefined;
  const meta = (
    <>
      <p className="text-label text-muted-foreground">
        {m.backup_import_exported_at({
          when: whenOf(DateTime.toDateUtc(DateTime.makeUnsafe(preview.exportedAt))),
        })}
      </p>
      {preview.range !== undefined && (
        <p className="tabular text-label text-muted-foreground">
          {m.backup_import_range({
            from: formatShort(preview.range.from),
            to: formatShort(preview.range.to),
          })}
        </p>
      )}
    </>
  );
  return (
    <div className="flex flex-col gap-4">
      {other ? (
        <section className="flex flex-col gap-2 rounded-surface bg-selected p-4 text-selected-foreground">
          <h2 className="text-title font-bold">{m.backup_import_other_account_title()}</h2>
          {meta}
          <Field orientation="horizontal" className="items-center">
            <RoundCheck
              id={checkId}
              checked={confirmed}
              onCheckedChange={setConfirmed}
              aria-labelledby={labelId}
            />
            <FieldLabel
              id={labelId}
              htmlFor={checkId}
              className="min-h-target flex-1 cursor-pointer text-body leading-normal"
            >
              {m.backup_import_other_account_confirm()}
            </FieldLabel>
          </Field>
        </section>
      ) : (
        <div className="flex flex-col gap-1">{meta}</div>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-label font-medium text-muted-foreground">
          {m.backup_import_adds_title()}
        </h2>
        {nothing ? (
          <p className="text-body">{m.backup_import_nothing_to_add()}</p>
        ) : (
          <Card className="p-1.5">
            <ul className="flex flex-col gap-0.5">
              {KINDS.filter(([key]) => (preview.adds[key] ?? 0) > 0).map(([key, label]) => (
                <li key={key}>
                  <Item title={label({ count: preview.adds[key] ?? 0 })} className="tabular" />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
      {preview.alreadyThere > 0 && (
        <p className="tabular text-body">
          {m.backup_import_already_there({ count: preview.alreadyThere })}
        </p>
      )}
      <NotEntered counts={preview.notEntered} />
      {preview.adds.photos > 0 && (
        <PhotoPick chosen={pack} error={packError} disabled={asking} onPick={onPickPack} />
      )}
      <div className="flex flex-col gap-2">
        <Button
          size="primary"
          className="w-full"
          disabled={!online || blocked !== undefined}
          pending={asking}
          onClick={() => setSure(true)}
        >
          {m.backup_import_restore()}
        </Button>
        {!online && <OfflineLine />}
        {blocked !== undefined && (
          <p role="status" className="text-center text-label text-muted-foreground">
            {blocked()}
          </p>
        )}
        {problem !== undefined && (
          <p role="alert" className="text-center text-label text-destructive">
            {PROBLEMS[problem]()}
          </p>
        )}
        <Button size="touch" variant="ghost" className="w-full" disabled={asking} onClick={onClose}>
          {m.backup_import_close()}
        </Button>
      </div>
      <ConfirmDialog
        open={sure}
        onOpenChange={setSure}
        title={m.backup_import_confirm_title()}
        detail={m.backup_import_confirm_detail()}
        cancelLabel={m.common_cancel()}
        actions={[
          {
            label: m.backup_import_restore(),
            onClick: () => {
              setSure(false);
              onRestore(other && confirmed);
            },
          },
        ]}
      />
    </div>
  );
}
