import { cn } from "cn";
import { m } from "../i18n/index.ts";
import { Button } from "./waiting-button.tsx";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "./empty.tsx";

/** The one thing to do when a read failed (`onRetry`: the default `다시 시도`), or when there is nothing to read (`exit`). */
type Way =
  | { readonly onRetry: () => void; readonly exit?: undefined }
  | {
      /** Where to go instead: a short verb for a place (`하루로 돌아가기`). */
      readonly exit: { readonly label: string; readonly onClick: () => void };
      readonly onRetry?: undefined;
    };

/**
 * What happened and the one thing to do. A failed read offers `onRetry`; a page of something that is not there (a row
 * deleted on another device) offers `exit`, the way back to where it was. The shape of the screen stays where it can.
 */
export function ErrorState({
  title,
  detail,
  onRetry,
  exit,
  className,
}: {
  readonly title: string;
  readonly detail?: string;
  readonly className?: string;
} & Way) {
  return (
    <Empty role="alert" className={cn("flex-none px-page py-8", className)}>
      <EmptyHeader>
        <EmptyTitle className="text-title font-bold">{title}</EmptyTitle>
        {detail !== undefined && <EmptyDescription>{detail}</EmptyDescription>}
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="touch" onClick={exit?.onClick ?? onRetry}>
          {exit?.label ?? m.common_retry()}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
