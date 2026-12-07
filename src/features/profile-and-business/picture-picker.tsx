"use client";

import { CircleAlertIcon, UploadIcon } from "lucide-react";
import { useRef } from "react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { cropToSquare } from "@/lib/crop-picture";
import { pictureErrors, profileEdit } from "./content";
import { checkPicture, type PictureCheck } from "./rules";

export type PictureRefusal = Exclude<PictureCheck, "ok">;

export function PicturePicker({
  name,
  shown,
  error,
  busy,
  onPicked,
  onError,
  onRemove,
}: {
  name: string;
  shown: string | null;
  error?: PictureRefusal;
  busy: boolean;
  onPicked: (url: string, file: File) => void;
  onError: (refusal: PictureRefusal | undefined) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const result = await checkPicture(file);
    if (result !== "ok") {
      onError(result);
      return;
    }
    const url = await cropToSquare(file);
    if (url === null) {
      onError("INVALID_PROFILE_PICTURE_FILE");
      return;
    }
    const blob = await fetch(url).then((res) => res.blob());
    const croppedFile = new File([blob], file.name || "avatar.png", { type: blob.type || file.type || "image/png" });
    onError(undefined);
    onPicked(url, croppedFile);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        name="profile_picture"
        accept="image/png,image/jpeg"
        tabIndex={-1}
        aria-hidden="true"
        disabled={busy}
        onChange={pick}
        className="sr-only"
      />
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar name={name} picture={shown} className="size-16 text-lg" />
        {shown ? <span className="flex-1" /> : <p className="min-w-0 flex-1 text-sm text-muted-foreground">{profileEdit.noPhoto}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-10 px-4" disabled={busy} onClick={() => input.current?.click()}>
            <UploadIcon aria-hidden="true" />
            {shown ? profileEdit.replace : profileEdit.upload}
          </Button>
          {shown ? (
            <Button type="button" variant="ghost" className="h-10 px-4 text-primary dark:text-accent-foreground" disabled={busy} onClick={onRemove}>
              {profileEdit.remove}
            </Button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {pictureErrors[error]}
        </p>
      ) : null}
    </div>
  );
}
