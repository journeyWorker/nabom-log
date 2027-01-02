import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useRememberScreenBeforeMenu } from "~/features/feedback-form/index.ts";
import { hourName } from "~/entities/plan-item/index.ts";

import { useViewer } from "~/shared/auth/index.ts";
import { useDayStart } from "~/shared/lib/day/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useRememberFocusedOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { useRejectedRows } from "~/shared/outbox/index.ts";
import { useLitRoot } from "~/widgets/app-shell/index.ts";
import { AppBar, Avatar, Card } from "~/shared/ui/index.ts";
import { InstallRow } from "./install-row.tsx";
import { LogoutRow } from "./logout-row.tsx";
import { SettingsGroup } from "./settings-group.tsx";
import { SettingsRow } from "./settings-row.tsx";
import { WeatherRow } from "./weather-row.tsx";

/**
 * The settings, one screen: the person's card on top, then the groups, each a card of rows: what is kept (the routines and the emotions), what is said to the makers (a
 * report, the reports sent, the records the server refused while there are some), the records' way out and in and the
 * keys and the logins, the home screen, the licences of what the app is made with, and the sign-out. The gear of the growth tab and of the side navigation opens it. A group of
 * the list is a screen of its own.
 */
export function SettingsPage() {
  useRememberScreenBeforeMenu();
  useRememberFocusedOpener();
  useRestoreOpener();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const litRoot = useLitRoot();
  const viewer = useViewer().data;
  const rejected = useRejectedRows(viewer?.id).length;
  const dayStart = useDayStart();
  return (
    <main className="w-full pb-6">
      <AppBar
        title={m.settings_title()}
        backLabel={m.common_back()}
        onBack={() =>
          canGoBack ? router.history.back() : void router.navigate({ to: litRoot, replace: true })
        }
      />
      <div data-arrive className="flex flex-col gap-4 px-margin pt-4">
        {/* the person the settings are of, on top (Avara's profile-page, solid): the name holds its line before it is read, so nothing under it moves when it comes */}
        <Card className="flex-row items-center gap-4 p-5">
          <Avatar name={viewer?.name ?? ""} />
          <p className="min-h-7 min-w-0 flex-1 truncate text-title font-bold">{viewer?.name}</p>
        </Card>
        <SettingsGroup>
          <SettingsRow to="/routines" label={m.routine_manage()} />
          <SettingsRow to="/moods" label={m.record_manage()} />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow
            to="/settings/day-start"
            label={m.settings_day_start()}
            detail={hourName(dayStart)}
          />
          <WeatherRow />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow to="/feedback" label={m.feedback_entry()} />
          <SettingsRow to="/feedback-sent" label={m.feedback_sent_list()} />
          {rejected > 0 && (
            <SettingsRow
              to="/rejected"
              label={m.settings_rejected()}
              detail={m.rejected_menu_count({ count: rejected })}
            />
          )}
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow to="/settings/export" label={m.settings_export()} />
          <SettingsRow to="/settings/import" label={m.settings_import()} />
          <SettingsRow to="/settings/tokens" label={m.settings_tokens()} />
          <SettingsRow to="/settings/logins" label={m.settings_logins()} />
          {viewer?.operator === true && <SettingsRow to="/invites" label={m.auth_invites()} />}
          <InstallRow />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow to="/settings/licenses" label={m.settings_licenses()} />
        </SettingsGroup>
        <LogoutRow />
      </div>
    </main>
  );
}
