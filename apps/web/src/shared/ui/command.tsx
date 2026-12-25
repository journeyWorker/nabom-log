import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/classes/index.ts";
import { IconSearch } from "./art/index.ts";
import { Item } from "./item.tsx";

const Active = createContext<{
  readonly active: string | undefined;
  readonly setActive: (id: string) => void;
}>({ active: undefined, setActive: () => undefined });

const OPTION = "[role=option]:not(:disabled)";

/**
 * Avara's `command` laid in the page, not in a dialog: a card with the search on top (a magnifier and the field) and the
 * list under it, in groups with a heading each. What the words name is the caller's to say (`query`, and the groups and
 * items it draws for it); `empty` is said under the field when nothing is left, and `found` (how many are left) is said
 * to a reader only, as the combobox pattern says a list's results: both are the one live region of the search, there
 * before its words change, so a reader hears each new count and nothing on the screen moves for it. The field keeps the
 * focus while the arrow keys move along the items (the one they are on has the `accent` face and is the one a reader
 * reads: `aria-activedescendant`) and Enter chooses it; a press chooses one too. The first item is the one the keys
 * start on whenever the words change.
 */
export function Command({
  label,
  query,
  onQueryChange,
  empty,
  found,
  children,
  className,
}: {
  /** What is searched for: the field's name and its placeholder. */
  readonly label: string;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  /** Said under the field when nothing is found. */
  readonly empty?: string;
  /** What the words found, in a sentence (`동네 1개를 찾았어요`): said to a reader when it changes, not drawn. */
  readonly found?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [active, setActive] = useState<string | undefined>(undefined);

  /* the words changed: the keys start again on the first item that is left */
  useLayoutEffect(() => {
    setActive(list.current?.querySelector<HTMLElement>(OPTION)?.id);
  }, [query]);

  const key = (event: KeyboardEvent<HTMLInputElement>): void => {
    const all = [...(list.current?.querySelectorAll<HTMLElement>(OPTION) ?? [])];
    const at = all.findIndex((option) => option.id === active);
    if (event.key === "Enter") {
      if (at < 0) return;
      event.preventDefault();
      all[at]?.click();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step === undefined || all.length === 0) return;
    event.preventDefault();
    const next = all[(at + step + all.length) % all.length];
    if (next === undefined) return;
    setActive(next.id);
    next.scrollIntoView({ block: "nearest" });
  };

  return (
    <Active.Provider value={{ active, setActive }}>
      <div
        data-slot="command"
        className={cn("flex flex-col rounded-group bg-card shadow-raised", className)}
      >
        <label className="flex min-h-row items-center gap-3 border-b border-border px-4">
          <IconSearch size={20} className="shrink-0 text-muted-foreground" />
          <span className="sr-only">{label}</span>
          <input
            type="search"
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active}
            placeholder={label}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={key}
            className="h-row min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          className="flex flex-col gap-2 p-1.5"
        >
          {children}
        </div>
        <p
          role="status"
          data-slot="command-status"
          className={
            empty === undefined
              ? "sr-only"
              : "px-4 pb-6 pt-4 text-center text-label text-muted-foreground"
          }
        >
          {empty ?? found}
        </p>
      </div>
    </Active.Provider>
  );
}

/** A group of a `Command`'s list: its heading, then its items. */
export function CommandGroup({
  heading,
  children,
}: {
  readonly heading: string;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-0.5">
      <p id={id} className="px-4 pb-1 pt-3 text-label font-medium text-muted-foreground">
        {heading}
      </p>
      {children}
    </div>
  );
}

/**
 * One item of a `Command`: the app's line (`Item`) as an option. The chosen one has the app's mark of a choice
 * (`selected-mark`); it takes no Tab of its own (the field keeps the focus), and while `disabled` it takes no press.
 * The keys go on from the item the pointer is on: for a mouse that moves, and for a finger that is put down and held
 * still, or its item would have the face of a press while another kept that of the keys.
 */
export function CommandItem({
  title,
  selected = false,
  disabled = false,
  onSelect,
}: {
  readonly title: string;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}) {
  const id = useId();
  const { active, setActive } = useContext(Active);
  const take = (): void => {
    if (active !== id) setActive(id);
  };
  return (
    <Item
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={selected}
      data-active={active === id ? "" : undefined}
      title={title}
      selected={selected}
      disabled={disabled}
      onPointerDown={take}
      onPointerMove={take}
      onClick={onSelect}
      className="select-none data-active:bg-accent"
    />
  );
}
