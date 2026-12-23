import { Context } from "effect";

export interface LoginRenewalSinkShape {
  /**
   * What the sign-in library gave for the device to keep in place of what it holds. The words are the library's own and
   * nothing here reads them; each string is one of them and stays one.
   */
  readonly record: (renewed: ReadonlyArray<string>) => void;
}

/**
 * Where `Sessions` puts that reading a login made it last longer. It is told at the read, not returned with the person:
 * the request may still be refused or fail after it, and the session is already renewed. The edge provides a sink for
 * each request; a read run anywhere else gets one that drops it.
 */
export const LoginRenewalSink = Context.Reference<LoginRenewalSinkShape>(
  "@nabom/application/ports/login-renewal/LoginRenewalSink",
  { defaultValue: () => ({ record: () => undefined }) },
);
