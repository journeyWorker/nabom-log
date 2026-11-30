import { useState } from "react";
import { Avatar, Command, CommandGroup, CommandItem, CopyButton } from "~/shared/ui/index.ts";
import { Specimen } from "./specimen.tsx";

const PLACES = [
  { group: "Seoul", names: ["Mapo", "Seodaemun", "Jongno"] },
  { group: "Gyeonggi", names: ["Goyang", "Paju"] },
] as const;

function CommandCell({ disabled = false }: { readonly disabled?: boolean }) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState("Mapo");
  const groups = PLACES.map(({ group, names }) => ({
    group,
    names: names.filter((name) => name.includes(query.trim())),
  })).filter(({ names }) => names.length > 0);
  return (
    <Command
      label="Find a place"
      query={query}
      onQueryChange={setQuery}
      {...(groups.length === 0 ? { empty: "Nothing found" } : {})}
    >
      {groups.map(({ group, names }) => (
        <CommandGroup key={group} heading={group}>
          {names.map((name) => (
            <CommandItem
              key={name}
              title={name}
              selected={name === chosen}
              disabled={disabled}
              onSelect={() => setChosen(name)}
            />
          ))}
        </CommandGroup>
      ))}
    </Command>
  );
}

/** The parts of the settings (avara-redesign stage 4): the person's face, the search over a list, the copy button. */
export function SettingsSections() {
  return (
    <>
      <Specimen
        name="Avatar (Avara ui-avatar): the first letter of the name"
        cells={{ default: <Avatar name="Ttottungi" /> }}
      />
      <Specimen
        name="Command (Avara command, in the page): type Ma, arrows, Enter"
        cells={{ default: <CommandCell />, disabled: <CommandCell disabled /> }}
      />
      <Specimen
        name="CopyButton (Avara copy-button)"
        cells={{
          default: <CopyButton value="nbm_example" label="Copy" copiedLabel="Copied" />,
          disabled: <CopyButton value="nbm_example" label="Copy" copiedLabel="Copied" disabled />,
        }}
      />
    </>
  );
}
