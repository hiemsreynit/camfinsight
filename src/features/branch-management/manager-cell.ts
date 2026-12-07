import { branchManagerOf, deactivatedManagersOf } from "@/lib/branch-helpers";
import { initialsOf } from "@/lib/initials";
import type { ManagerRow } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import { branchList } from "./content";

export type ManagerCell = {
  /** Two letters in the round mark, or "–" when nobody is named */
  initials: string;
  name: string;
  /** The lines under the name, in order */
  notes: string[];
};

export function managerCell(branch: Branch, managers: ManagerRow[], ownerName = "Owner"): ManagerCell {
  const holder = branchManagerOf(managers, branch.branch_id);
  if (holder) return { initials: initialsOf(holder.user.user_name), name: holder.user.user_name, notes: [branchList.branchManager] };
  const deactivated = deactivatedManagersOf(managers, branch.branch_id).length > 0;
  const notes = deactivated ? [branchList.managerDeactivated] : [];
  if (branch.is_active) {
    return { initials: initialsOf(ownerName), name: ownerName, notes: [branchList.ownerManaged, ...notes] };
  }
  return { initials: "–", name: branchList.noManager, notes };
}
