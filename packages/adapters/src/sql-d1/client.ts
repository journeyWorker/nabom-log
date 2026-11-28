import * as D1 from "@effect/sql-d1/D1Client";
import { Layer } from "effect";

/**
 * The D1 client of a binding: what `commit` and the stores of this adapter run on. The composition root passes the
 * binding (`env.DB`); a test passes the one miniflare gives. The layer cannot fail; `orDie` drops the config error
 * type `D1Client.layer` declares for its `Config` variant.
 */
export const SqlD1 = (db: D1Database): Layer.Layer<D1.D1Client> =>
  D1.layer({ db }).pipe(Layer.orDie);
