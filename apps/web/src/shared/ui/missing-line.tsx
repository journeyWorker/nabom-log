import type { ReactNode } from "react";

/**
 * The line above a form's main button that says what is still missing for it (`제목을 적어 주세요`): the one rule of the
 * forms that name a thing. While something is missing the button is faded and takes no press; this line says what. Its
 * place is held (20px) whether it says something or not, so the button and what is under it do not move when it goes.
 * It is a status, in the quiet ink: nothing was refused, the person has only not finished.
 */
export function MissingLine({ children }: { readonly children?: ReactNode }) {
  return (
    <p role="status" className="h-5 text-center text-label text-muted-foreground">
      {children}
    </p>
  );
}
