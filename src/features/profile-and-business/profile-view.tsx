"use client";

import { Building2Icon, GlobeIcon, MailIcon, ShieldCheckIcon, UserIcon } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/api/auth";
import type { RoleName } from "@/lib/types/authentication";
import { profileView, words } from "./content";
import { DetailRow, DetailRows } from "./detail-rows";

export function RoleBadge({ role }: { role: RoleName }) {
  return (
    <span className="inline-flex items-center rounded-full bg-card px-2.5 py-0.5 text-xs font-medium text-accent-foreground ring-1 ring-border">
      {role === "BUSINESS_OWNER" ? words.roleOwner : words.roleManager}
    </span>
  );
}

export function ProfileView({
  user,
  onChangeEmail,
}: {
  user: Profile;
  onChangeEmail: (opener: HTMLElement) => void;
}) {
  const owner = user.role_name === "BUSINESS_OWNER";
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-4 border-b bg-accent/40 p-5">
        <UserAvatar name={user.user_name} picture={user.profile_picture} className="size-20 text-xl ring-4 ring-card" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl font-semibold wrap-anywhere">{user.user_name}</span>
            <RoleBadge role={user.role_name} />
          </div>
          <span className="text-sm text-muted-foreground wrap-anywhere">{user.email}</span>
        </div>
      </div>
      <DetailRows>
        <DetailRow icon={UserIcon} label={profileView.fullName}>
          {user.user_name}
        </DetailRow>
        <DetailRow
          icon={MailIcon}
          label={profileView.email}
          action={
            <Button type="button" variant="outline" className="h-10 px-3" onClick={(event) => onChangeEmail(event.currentTarget)}>
              <MailIcon aria-hidden="true" />
              {profileView.changeEmail}
            </Button>
          }
        >
          {user.email}
        </DetailRow>
        <DetailRow icon={ShieldCheckIcon} label={profileView.role}>
          {owner ? words.roleOwner : words.roleManager}
        </DetailRow>
        <DetailRow icon={Building2Icon} label={owner ? profileView.access : profileView.assignedBranch}>
          {owner ? words.allBranches : (user.branch?.branch_name ?? words.allBranches)}
        </DetailRow>
        <DetailRow icon={GlobeIcon} label={profileView.language}>
          {user.language}
        </DetailRow>
      </DetailRows>
    </section>
  );
}
