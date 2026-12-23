import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { useBackTo } from "~/shared/lib/history/index.ts";
import { IconArrowRight } from "~/shared/ui/art/index.ts";
import { AppBar, ErrorState, Item, Skeleton } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { factsOf, keyOf, type NoticeGroup } from "../model/notices.ts";
import { useNotices } from "../model/use-notices.ts";
import { LicenseLayer } from "./license-layer.tsx";
import { SettingsGroup } from "./settings-group.tsx";

/**
 * The open source the app ships, by name: a line opens the licence's text over the list (`LicenseLayer`), so closing it
 * finds the list where it was.
 */
export function LicensesPage() {
  const { groups, isError, retry } = useNotices();
  const [opened, setOpened] = useState<NoticeGroup | undefined>(undefined);
  /* opened by address, back goes to the settings */
  const leave = useBackTo({ to: "/settings" });
  return (
    <main className="w-full pb-6">
      <AppBar title={m.settings_licenses()} backLabel={m.common_back()} onBack={leave} />
      <div data-arrive className="px-margin pt-4">
        <Fade face={groups !== undefined ? "list" : isError ? "error" : "pending"} fit>
          {groups === undefined && !isError && (
            <Skeleton aria-label={m.common_loading()} className="h-24" />
          )}
          {groups === undefined && isError && (
            <ErrorState
              title={m.errors_load_title()}
              detail={m.errors_load_detail()}
              onRetry={retry}
            />
          )}
          {groups !== undefined && (
            <SettingsGroup>
              {groups.map((group) => (
                <li key={keyOf(group)}>
                  <Item
                    onClick={() => setOpened(group)}
                    title={group.name}
                    description={factsOf(group)}
                    actions={<IconArrowRight size={20} className="shrink-0" />}
                  />
                </li>
              ))}
            </SettingsGroup>
          )}
        </Fade>
      </div>
      <LicenseLayer notice={opened} onClose={() => setOpened(undefined)} />
    </main>
  );
}
