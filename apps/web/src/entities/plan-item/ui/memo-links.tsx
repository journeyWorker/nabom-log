import { m } from "~/shared/i18n/index.ts";
import { ExternalLink } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { linksOf } from "../model/memo.ts";

/**
 * The addresses of a memo, under it: one cannot be pressed inside a field, so they stand there as a reading of the text,
 * each opening in a new tab. They come as they are typed: what is under them gives them room in 200ms and takes it back
 * (D40).
 */
export function MemoLinks({ text }: { readonly text: string }) {
  const links = linksOf(text);
  return (
    <Collapse show={links.length > 0} duration="base">
      <ul aria-label={m.day_memo_links()} className="flex flex-col">
        {links.map((address) => (
          <li key={address}>
            <ExternalLink href={address} label={m.day_memo_link_new_tab({ url: address })}>
              {address}
            </ExternalLink>
          </li>
        ))}
      </ul>
    </Collapse>
  );
}
