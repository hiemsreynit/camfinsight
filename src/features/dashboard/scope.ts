import { ALL_BRANCHES, type Scope } from "./figures";

export type DashboardScope = {
  locked: boolean;
  /** Null is All branches */
  branch_id: string | null;
  /** The scope's branch name; empty for All branches */
  branch_name: string;
};

/** F2 (the welcome), the not-enough-data state, or F3 */
export type ViewState = "welcome" | "not_enough_data" | "dashboard";

/** The scope in the shape the figures read: the four branches, or one */
export const figuresScope = (scope: DashboardScope): Scope => (scope.branch_id === null ? ALL_BRANCHES : { kind: "branch", branch_id: scope.branch_id });
