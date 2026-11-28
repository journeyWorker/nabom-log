import type { ReactNode } from "react";
import { m, type Say } from "~/shared/i18n/index.ts";
import { IconPlusSquare, IconShare } from "~/shared/ui/art/index.ts";
import { BottomSheet, Button, DrawerTitle } from "~/shared/ui/index.ts";

/** What Safari shows for the step, so the person can find it on the screen. */
const STEPS: ReadonlyArray<{
  readonly text: Say;
  readonly shows: () => ReactNode;
}> = [
  { text: m.install_ios_step1, shows: () => <IconShare size={24} /> },
  { text: m.install_ios_step2, shows: () => <IconPlusSquare size={24} /> },
  {
    text: m.install_ios_step3,
    shows: () => (
      <span className="rounded-full bg-muted px-3 text-label font-medium text-foreground">
        {m.common_add()}
      </span>
    ),
  },
];

/** The three steps for iOS Safari in a bottom sheet. */
export function InstallSteps({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <DrawerTitle className="pb-2 text-title font-bold">{m.install_ios_title()}</DrawerTitle>
      <ol className="flex flex-col">
        {STEPS.map((step, index) => (
          <li
            key={index}
            className="flex min-h-row items-center gap-3 border-b border-border last:border-b-0"
          >
            <span className="tabular flex size-sticker shrink-0 items-center justify-center rounded-full bg-selected text-label font-bold text-selected-foreground">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 text-body">{step.text()}</span>
            <span className="flex shrink-0 items-center text-foreground">{step.shows()}</span>
          </li>
        ))}
      </ol>
      <Button
        variant="outline"
        size="touch"
        className="mt-4 w-full"
        onClick={() => onOpenChange(false)}
      >
        {m.install_dismiss()}
      </Button>
    </BottomSheet>
  );
}
