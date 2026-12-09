import { useState } from "react";
import { AppBar, Segmented } from "~/shared/ui/index.ts";
import { AvaraSections } from "./avara-sections.tsx";
import { FieldSections } from "./field-sections.tsx";
import { FrameSections } from "./frame-sections.tsx";
import { PressSections } from "./press-sections.tsx";
import { OrderSections } from "./order-sections.tsx";
import { PhotoSections } from "./photo-sections.tsx";
import { SettingsSections } from "./settings-sections.tsx";
import { ShellSections } from "./shell-sections.tsx";
import { V4Sections } from "./v4-sections.tsx";

type Theme = "light" | "dark";
const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

/**
 * Every part of `shared/ui` in every state (default, pressed, focus, disabled, pending, selected, error), in the
 * light and the dark theme. It is for the people who make the app: the dev server has it at `/dev/gallery`, and the
 * build has none of it (`routes/dev.gallery.tsx`). The theme is the page's own `dark` class, as the device sets it.
 * A pressed or focused cell has the part's own pressed or focus classes put on it so it can be looked at; a part
 * can also be pressed and focused here for real.
 */
export function GalleryPage() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const choose = (next: Theme): void => {
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
  };
  return (
    <main className="mx-auto w-full max-w-md pb-16">
      <AppBar title="Gallery" />
      <div className="px-margin pb-4">
        <Segmented options={THEMES} value={theme} onValueChange={choose} aria-label="theme" />
      </div>
      <PressSections />
      <FieldSections />
      <FrameSections />
      <V4Sections />
      <AvaraSections />
      <ShellSections />
      <OrderSections />
      <PhotoSections />
      <SettingsSections />
    </main>
  );
}
