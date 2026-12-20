import { m } from "~/shared/i18n/index.ts";
import { AppBar, Columns } from "~/shared/ui/index.ts";
import { PendingBody } from "~/widgets/app-shell/index.ts";

/**
 * The 할 일 tab's own paper while the app opens on it: its head, in the tab's columns. The list comes into the body
 * under it, `일정 적기` and its groups with it. Nothing here is pressed.
 */
export function TodoPending() {
  return (
    <Columns from="expanded" side={<div aria-hidden className="flex-1" />}>
      <main aria-busy aria-label={m.common_tab_todo()} className="flex flex-1 flex-col">
        <AppBar title={m.common_tab_todo()} />
        <PendingBody />
      </main>
    </Columns>
  );
}
