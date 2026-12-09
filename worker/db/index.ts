import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { traceD1 } from "../trace";
import * as schema from "./schema";

// Better-Auth's queries go through here too: the live trace times some of them.
// The binding is read on first use, not here (see traceD1).
export const db = drizzle(traceD1(() => env.DB), { schema });
