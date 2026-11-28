import { Schema } from "effect";

/** The fields of the page that makes a token (`page:token-new`): only the name. The value of a made token is never one of them. */
export const TokenFields = Schema.Struct({ name: Schema.String });
