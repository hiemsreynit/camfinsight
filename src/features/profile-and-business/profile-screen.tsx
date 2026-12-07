"use client";

import { PencilIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Fresh } from "@/components/shared/fresh";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/lib/api/auth";
import { getProfileAction } from "@/lib/session/actions";
import { useArrivalFocus } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { ChangeEmailDialog, type EmailDialogState } from "./change-email-dialog";
import { loadError, profileEdit, profileView } from "./content";
import { PageTitle } from "./page-title";
import { ProfileForm } from "./profile-form";
import { ProfileView } from "./profile-view";
import { SettingsSkeleton } from "./settings-skeleton";

export function ProfileScreen() {
  return (
    <Fresh>
      <Screen />
    </Fresh>
  );
}

function Screen() {
  const { root, focusNext } = useArrivalFocus("h2");
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useTransientDialog<EmailDialogState>(null);
  const [openings, setOpenings] = useState(0);

  const fetchProfile = useCallback(async () => {
    setLoadState("loading");
    const result = await getProfileAction();
    if (result.ok) {
      setProfile(result.data);
      setLoadState("ready");
    } else {
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchProfile();
  }, [fetchProfile]);

  const ready = loadState === "ready" && profile !== null;

  return (
    <div ref={root} className="flex flex-col gap-6" data-screen="profile">
      <PageTitle
        title={editing ? profileEdit.heading : profileView.heading}
        subtitle={editing ? undefined : profileView.subtitle}
        action={
          ready && !editing ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              onClick={() => {
                setEditing(true);
                focusNext("h2");
              }}
            >
              <PencilIcon aria-hidden="true" />
              {profileView.edit}
            </Button>
          ) : null
        }
      />
      <ScreenLoad
        state={loadState}
        skeleton={<SettingsSkeleton />}
        errorText={loadError.text}
        retryLabel={loadError.tryAgain}
        onRetry={() => void fetchProfile()}
      >
        {profile ? (
          editing ? (
            <ProfileForm
              user={profile}
              onUpdated={setProfile}
              onDone={() => {
                setEditing(false);
                focusNext("h2");
              }}
            />
          ) : (
            <ProfileView
              user={profile}
              onChangeEmail={(opener) => {
                setOpenings((count) => count + 1);
                setDialog({ opener });
              }}
            />
          )
        ) : null}
      </ScreenLoad>
      {profile ? (
        <ChangeEmailDialog
          key={openings}
          user={{ user_id: profile.user_id, email: profile.email }}
          state={dialog}
          onEmailChanged={(newEmail) => setProfile((prev) => (prev ? { ...prev, email: newEmail } : prev))}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
