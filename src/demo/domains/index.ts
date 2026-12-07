import "server-only";

import { registerJobs } from "../core/jobs";
import type { Router } from "../core/router";
import { register as advisorReports } from "./advisor-reports";
import { register as banking } from "./banking";
import { register as finance } from "./finance";
import { register as identity } from "./identity";
import { register as insights } from "./insights";
import { register as integrations } from "./integrations";
import { register as items } from "./items";
import { register as sales } from "./sales";

/** Every gateway endpoint the demo answers, by domain. */
export function registerAll(r: Router) {
  registerJobs(r);
  identity(r);
  sales(r);
  items(r);
  banking(r);
  finance(r);
  insights(r);
  advisorReports(r);
  integrations(r);
}
