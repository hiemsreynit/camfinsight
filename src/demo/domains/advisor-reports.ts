import "server-only";

import type { Router } from "../core/router";
import { registerAdvisor } from "./advisor-reports/advisor";
import { registerReports } from "./advisor-reports/reports";

/** AI Advisor chat and monthly reports. */

export { advisorState, type AdvisorMessage, type AdvisorSession, type AdvisorState } from "./advisor-reports/advisor";
export { reportsState, type ReportsState } from "./advisor-reports/reports";

export function register(r: Router) {
  registerAdvisor(r);
  registerReports(r);
}
