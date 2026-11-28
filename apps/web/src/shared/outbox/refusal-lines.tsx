/** The reasons of a section's refused writes, one line each under the section (see `rejections.ts`). */
export function RefusalLines({ messages }: { readonly messages: ReadonlyArray<string> }) {
  return messages.map((message) => (
    <p key={message} role="status" className="text-label text-destructive">
      {message}
    </p>
  ));
}
