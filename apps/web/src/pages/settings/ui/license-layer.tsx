import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AppBar,
  ExternalLink,
  FullLayer,
} from "~/shared/ui/index.ts";
import { factsOf, keyOf, paragraphsOf, type NoticeGroup } from "../model/notices.ts";

/**
 * One line of the licences, opened over the whole window: where its source is, the packages that stand under its name,
 * and the licence's text, with a line over it when that text is of more than the package. `above`: from 600px the list is a dialog, and the text stands over it.
 */
export function LicenseLayer({
  notice,
  onClose,
}: {
  readonly notice: NoticeGroup | undefined;
  readonly onClose: () => void;
}) {
  /* what it says stays drawn while the layer leaves */
  const [last, setLast] = useState(notice);
  if (notice !== undefined && notice !== last) setLast(notice);
  const shown = notice ?? last;
  /* the packages of one line have one text: what is known of it by one of them is so for all */
  const whole =
    shown !== undefined && [shown, ...shown.others].some((each) => each.wholeRepository === true);
  return (
    <FullLayer
      above
      open={notice !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      aria-label={shown?.name ?? ""}
      className="h-(--visual-viewport-height) w-full overflow-y-auto overscroll-contain bg-background"
    >
      {shown !== undefined && (
        <div className="mx-auto w-full max-w-md two:max-w-[560px]">
          <AppBar
            title={<span className="wrap-anywhere">{shown.name}</span>}
            backLabel={m.common_back()}
            onBack={onClose}
          />
          <div className="flex flex-col px-margin pt-formtop pb-[calc(var(--space-margin)*2+env(safe-area-inset-bottom))]">
            <p className="tabular text-label text-muted-foreground">{factsOf(shown)}</p>
            <ExternalLink
              href={shown.source}
              label={m.settings_licenses_source_open({ url: shown.source })}
            >
              {shown.source.replace(/^https?:\/\//, "")}
            </ExternalLink>
            {shown.others.length > 0 && (
              <Accordion type="single" collapsible>
                <AccordionItem value="others">
                  <AccordionTrigger>
                    {m.settings_licenses_others({ count: shown.others.length })}
                  </AccordionTrigger>
                  <AccordionContent>
                    <ul className="flex flex-col gap-1 pb-3">
                      {shown.others.map((other) => (
                        <li key={keyOf(other)} className="flex justify-between gap-3 text-label">
                          <span className="min-w-0 wrap-anywhere">{other.name}</span>
                          <span className="tabular shrink-0 text-muted-foreground">
                            {other.version}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            )}
            <div className="mt-3 flex flex-col gap-3 border-t border-border pt-5 text-label">
              {whole && (
                <p className="text-muted-foreground">{m.settings_licenses_whole_repository()}</p>
              )}
              {paragraphsOf(shown.text).map((paragraph, at) => (
                <p key={at} lang="en" className="whitespace-pre-line wrap-anywhere">
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </FullLayer>
  );
}
