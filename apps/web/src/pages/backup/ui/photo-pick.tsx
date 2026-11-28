import { m } from "~/shared/i18n/index.ts";
import { Button, FilePick } from "~/shared/ui/index.ts";

/** The photos of an export are a zip made on a device. */
const PACK_TYPES = [".zip", "application/zip"];

/**
 * `사진 묶음 고르기`: the pack of photos that goes with the file. It is optional; the text records are added whether or
 * not one is chosen. A pack that cannot be read says so and can be changed. It is the same light green button as the
 * other second actions (`사진 받기`, `다시 보내기`), not the bordered one that reads as off. `again` is the label of a
 * pack chosen once more, after photos of the last one could not be read.
 */
export function PhotoPick({
  chosen,
  error,
  disabled,
  again = false,
  onPick,
}: {
  readonly chosen: { readonly name: string; readonly count: number } | undefined;
  readonly error: boolean;
  readonly disabled: boolean;
  readonly again?: boolean;
  readonly onPick: (file: File) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <FilePick
        accept={PACK_TYPES}
        onFilesChange={([file]) => {
          if (file !== undefined) onPick(file);
        }}
        render={<Button size="touch" variant="outline" className="w-full" disabled={disabled} />}
      >
        {(again ? m.backup_import_photo_repick : m.backup_import_photo_pick)()}
      </FilePick>
      {chosen !== undefined && (
        <p className="break-all text-label text-muted-foreground">
          {m.backup_import_photo_picked({ name: chosen.name, count: chosen.count })}
        </p>
      )}
      {error && (
        <p role="alert" className="text-label text-destructive">
          {m.backup_import_photo_pack_error()}
        </p>
      )}
    </div>
  );
}
