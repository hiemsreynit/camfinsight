import type { ManagerStatus } from "@/lib/branch-helpers";

export type ManagerAction = "reassign" | "resend" | "cancel_invite" | "reactivate" | "deactivate" | "remove";

export type ManagerActionSet = { buttons: ManagerAction[]; menu: ManagerAction[] };

const working: ManagerActionSet = { buttons: ["reassign"], menu: ["deactivate", "remove"] };
const invitee: ManagerActionSet = { buttons: ["resend", "cancel_invite"], menu: ["reassign"] };

export const managerActions: Record<ManagerStatus, ManagerActionSet> = {
  ACTIVE: working,
  AWAITING_PASSWORD_CHANGE: working,
  PENDING_ACTIVATION: invitee,
  INVITATION_EXPIRED: invitee,
  DEACTIVATED: { buttons: ["reactivate"], menu: ["reassign", "remove"] },
};
