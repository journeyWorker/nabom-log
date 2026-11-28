import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { openerProps, useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  ErrorState,
  Pressable,
  Skeleton,
} from "~/shared/ui/index.ts";
import { useSomedayItems } from "../model/use-someday-items.ts";
import { SomedayAddLine } from "./someday-add-line.tsx";
import { SomedayRow } from "./someday-row.tsx";

/** What names `언젠가 추가` for the focus to come back to after the line it turned into is closed. */
const ADD_OPENER = "add";

/**
 * The plans waiting in 언젠가, the longest-waiting on top, and `언젠가 추가` as the last line: pressed, the line turns into
 * a field (`SomedayAddLine`). A plan opens on a page of its own (`/someday/$id`); coming back, the focus is on its row.
 */
export function SomedayList() {
  const { items, isError, retry } = useSomedayItems();
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const wasAdding = useRef(false);

  /* the line is closed: the button it was is where the focus goes, so a keyboard is not left on nothing */
  useEffect(() => {
    if (wasAdding.current && !adding) addButton.current?.focus({ preventScroll: true });
    wasAdding.current = adding;
  }, [adding]);

  const open = (id: string): void => {
    remember(id);
    void navigate({ to: "/someday/$id", params: { id } });
  };

  /* the same line as the day's `추가`: the green plus on the paper */
  const add = (align: string) =>
    adding ? (
      <SomedayAddLine onDone={() => setAdding(false)} />
    ) : (
      <Pressable
        ref={addButton}
        {...openerProps(ADD_OPENER)}
        onClick={() => setAdding(true)}
        className={`group flex h-row items-center gap-3 rounded-full pr-4 text-body text-primary-text ${align}`}
      >
        <span className="flex size-target items-center justify-center">
          <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-75 ease-out group-active:scale-92 group-hover:brightness-95 motion-reduce:transition-none">
            <IconPlus size={20} />
          </span>
        </span>
        {m.someday_add()}
      </Pressable>
    );

  let body;
  if (items === undefined)
    body = isError ? (
      <ErrorState title={m.someday_load_title()} detail={m.errors_load_detail()} onRetry={retry} />
    ) : (
      <div aria-label={m.common_loading()} className="flex flex-col">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex h-row items-center gap-3 border-b border-border">
            <Skeleton className="size-mark rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        ))}
      </div>
    );
  else if (items.length === 0)
    body = (
      <Empty className="flex-none px-page py-10">
        <EmptyHeader>
          <EmptyMedia>
            <img src={characters.ttongguri.sit} alt="" className="h-40 w-auto" />
          </EmptyMedia>
          <EmptyTitle className="text-body font-normal text-muted-foreground">
            {m.someday_empty()}
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>{add("")}</EmptyContent>
      </Empty>
    );
  else
    body = (
      <>
        <ul className="flex flex-col">
          {items.map((item) => (
            <SomedayRow key={item.id} item={item} onOpen={() => open(item.id)} />
          ))}
        </ul>
        {add("self-start")}
      </>
    );

  return <div className="flex flex-col">{body}</div>;
}
