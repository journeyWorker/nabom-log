/**
 * The addresses a memo holds, to be opened by a press. Only `http://` and `https://` are links: a text that is not an
 * address stays text, and so does every other scheme (`javascript:`, `ftp:`, a bare `www.`).
 */
const ADDRESS = /https?:\/\/[^\s<>"'`]+/gi;

/** What an address of running text does not own: the punctuation that ends the sentence it stands in. */
const TRAILING = /[.,;:!?)\]}]+$/;

/** The addresses of a memo, in order and once each. */
export const linksOf = (memo: string): ReadonlyArray<string> => {
  const found = (memo.match(ADDRESS) ?? []).map((address) => address.replace(TRAILING, ""));
  return [...new Set(found)].filter(
    (address) => URL.canParse(address) && /^https?:\/\/[^/]/i.test(address),
  );
};
