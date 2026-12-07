"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { PasswordIdentity } from "@/lib/password-policy";
import { PasswordChecklist, type PasswordTexts } from "./password-checklist";
import { TextField, type TextFieldProps } from "./text-field";

export function PasswordField({
  checklist,
  texts,
  ...props
}: Omit<TextFieldProps, "type" | "trailing" | "children" | "icon"> & {
  checklist?: { identity: PasswordIdentity; emailOnly?: boolean };
  texts: PasswordTexts;
}) {
  const [visible, setVisible] = useState(false);
  const label = visible ? texts.hide : texts.show;
  return (
    <TextField
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-pressed={visible}
          disabled={props.disabled}
          onClick={() => setVisible((value) => !value)}
          className="size-10 text-muted-foreground"
        >
          {visible ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
        </Button>
      }
    >
      {checklist ? <PasswordChecklist password={String(props.value ?? "")} identity={checklist.identity} emailOnly={checklist.emailOnly} texts={texts} /> : null}
    </TextField>
  );
}
