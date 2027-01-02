/* shadcn components: the source of each is its own file here, written by `shadcn add` or `bun run ui:add` */
export { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion.tsx";
export { Alert, ErrorState, type AlertTone } from "./alert.tsx";
export { ReadError } from "./read-error.tsx";
export { Avatar } from "./avatar.tsx";
export { Badge } from "./badge.tsx";
export { Button } from "./waiting-button.tsx";
export { UpcomingButton } from "./upcoming-button.tsx";
export { Card, CardContent, CardFooter } from "./card.tsx";
export { Checkbox } from "./checkbox.tsx";
export { Command, CommandGroup, CommandItem } from "./command.tsx";
export { CopyButton } from "./copy-button.tsx";
export { ChoiceCard, ChoiceGroup } from "./choice-group.tsx";
export { Folder } from "./folder.tsx";
export { ImageViewer, type ImageViewerLabels } from "./image-viewer.tsx";
export { MasonryGrid } from "./masonry-grid.tsx";
export { MemoriesStack } from "./memories-stack.tsx";
export { Field, FieldError, FieldLabel, FieldSet } from "./field.tsx";
export { LocalWait } from "./local-wait.tsx";
export { DraftNote } from "./draft-note.tsx";
export { Progress, ProgressRing } from "./progress.tsx";
export { ReorderList } from "./reorder-list.tsx";
export type { Outside, ScreenPoint } from "./reorder-row.tsx";
export { StepperContent, StepperDots } from "./stepper.tsx";
export { Item } from "./item.tsx";
export { SaveSlot } from "./save-slot.tsx";
export { Skeleton } from "./skeleton.tsx";
export { Spinner } from "./spinner.tsx";
export { ToggleGroup, ToggleGroupItem } from "./toggle-group.tsx";

/* the product's own: what shadcn has no name for, or what composes it for the places that repeat */
export { AccessRow } from "./access-row.tsx";
export { AddLine } from "./add-line.tsx";
export { AnswerNotice } from "./answer-notice.tsx";
export { BottomSheet, DrawerTitle } from "./bottom-sheet.tsx";
export { Columns } from "./columns.tsx";
export { MissingLine } from "./missing-line.tsx";
export { OfflineNotice } from "./offline-notice.tsx";
export { ConfirmDialog, type ConfirmAction } from "./confirm-dialog.tsx";
export { EmptyStart } from "./empty-start.tsx";
export { ExternalLink } from "./external-link.tsx";
export { FilePick } from "./file-pick.tsx";
export { FullLayer } from "./full-layer.tsx";
export { IconButton } from "./icon-button.tsx";
export { CELL_FACE, CELL_FRAME, MonthTiles, TILE_GAP, WeekdayRow } from "./month-tiles.tsx";
export { MonthSteps, MonthStepsFrame, WELL_PRESS } from "./month-steps.tsx";
export { MonthTitle } from "./month-title.tsx";
export { AppBar } from "./app-bar.tsx";
export {
  StaleMarkProvider,
  StatusProvider,
  StatusSlot,
  useStaleMark,
  useStaleSeen,
  type StatusSummary,
  type StatusView,
} from "./status-slot.tsx";
export { PageFoot, PageShell, usePageBack } from "./page-shell.tsx";
export { useLeaveAsk } from "./leave-ask.tsx";
export { useEnding } from "./use-ending.ts";
export { PickRow } from "./pick-row.tsx";
export { Tile, Tiles, TitleTile } from "./tile.tsx";
export { Pressable } from "./button.tsx";
export { InlineField } from "./inline-field.tsx";
export { Input } from "./input.tsx";
export { RoundAction } from "./round-action.tsx";
export { RoundCheck } from "./round-check.tsx";
export { Switch } from "./switch.tsx";
export { SectionTitle } from "./section-title.tsx";
export { Segmented } from "./segmented.tsx";
export { TimeColumn, TimeColumns, TimePicker } from "./time-picker.tsx";
export { TimePickerSheet } from "./time-picker-sheet.tsx";
export { TextArea, TextField } from "./text-field.tsx";
export { Textarea } from "./textarea.tsx";
export { showToast, Toasts, type ToastMessage } from "./toast.tsx";
