import { SomedayList } from "./someday-list.tsx";
import { m } from "~/shared/i18n/index.ts";
import { AppBar } from "~/shared/ui/index.ts";

export function SomedayPage() {
  return (
    <main className="w-full pb-6">
      <AppBar title={m.common_tab_todo()} />
      <div className="px-page pt-2">
        <SomedayList />
      </div>
    </main>
  );
}
