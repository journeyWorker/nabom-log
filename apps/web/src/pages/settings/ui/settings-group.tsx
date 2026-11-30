import type { ReactNode } from "react";
import { Card } from "~/shared/ui/index.ts";

/**
 * One group of the settings' rows: the rows (`li`s) on one card, as the groups of Avara's `profile-page` (solid) stand
 * under the person's card. Alike things share a card; the groups are 16px apart by the page.
 */
export function SettingsGroup({ children }: { readonly children: ReactNode }) {
  return (
    <Card className="p-1.5">
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </Card>
  );
}
