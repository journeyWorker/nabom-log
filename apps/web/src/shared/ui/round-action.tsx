import type { ReactNode } from "react";
import { Pressable } from "./pressable.tsx";

/** The 64px round button of a sheet, on a tile face (green is where a person is and what was done, not a place to send), with its label under it: 내일, 날짜 고르기, 언젠가. */
export function RoundAction({
  icon,
  label,
  sublabel,
  onClick,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly sublabel?: string;
  readonly onClick: () => void;
}) {
  return (
    <Pressable
      onClick={onClick}
      className="group flex w-24 flex-col items-center gap-2 text-foreground"
    >
      <span className="flex size-target-large items-center justify-center rounded-full bg-tile transition-transform duration-100 ease-out group-active:scale-95 group-hover:brightness-95 motion-reduce:transition-none">
        {icon}
      </span>
      <span className="flex flex-col items-center">
        <span className="text-label font-medium">{label}</span>
        {sublabel !== undefined && (
          <span className="tabular text-caption text-muted-foreground">{sublabel}</span>
        )}
      </span>
    </Pressable>
  );
}
