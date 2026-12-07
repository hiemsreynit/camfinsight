/** `roles.role_name` */
export type RoleName = "BUSINESS_OWNER" | "BRANCH_MANAGER";

export type Language = "English" | "Khmer";

/** A user with the role name joined in place of `role_id`. */
export type User = {
  /** Optional in branch-manager projections; authenticated accounts are found by email. */
  user_id?: string;
  user_name: string;
  email: string;
  role_name: RoleName;
  /** Null for a business owner (not tied to one branch) and for an owner who hasn't set up a business yet */
  branch_id?: string | null;
  /** Null until the owner has done the business setup */
  business_id?: string | null;
  is_email_verified: boolean | null;
  requires_password_change: boolean;
  is_active: boolean;
  google_account_id?: string | null;
  profile_picture?: string | null;
  /** Default `English` */
  language: Language;
  /** Linked Telegram chat for alerts; null when not linked */
  telegram_chat_id?: string | null;
  /** Set when the user is removed (a manager removed); the row is kept for history */
  deleted_at?: string | null;
};

/** `invitations.status` */
export type InvitationStatus = "INVITED" | "EXPIRED";

/** The `invitations` row of a manager who was invited (Branch Management reads it for the derived status) */
export type Invitation = {
  status: InvitationStatus;
  sent_at: string | null;
  expires_at: string | null;
  accepted_at?: string | null;
  /** The branch the invitee will manage; follows `users.branch_id` while the invitation isn't accepted */
  branch_id: string | null;
};
