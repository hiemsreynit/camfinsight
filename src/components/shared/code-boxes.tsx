"use client";

import { OTPField } from "@base-ui/react/otp-field";
import { CircleAlertIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { fill } from "@/lib/fill";

const LENGTH = 6;

export function CodeBoxes({
  value,
  onChange,
  onShortPaste,
  error,
  disabled,
  texts,
}: {
  texts: { groupLabel: string; box: string };
  value: string;
  onChange: (value: string) => void;
  onShortPaste: () => void;
  error?: string;
  disabled?: boolean;
}) {
  const invalid = !!error;
  const wrapper = useRef<HTMLDivElement>(null);
  const submitted = useRef(false);
  // The last box was just filled: send the form, so nobody has to find the button. This runs after the state holding the full
  // code has rendered (the form's submit handler reads it), and once per fill: editing a digit and filling it again sends again.
  useEffect(() => {
    if (value.length < LENGTH) {
      submitted.current = false;
      return;
    }
    if (submitted.current) return;
    submitted.current = true;
    wrapper.current?.closest("form")?.requestSubmit();
  }, [value]);
  // base-ui ignores `aria-label` on the first box, so that one is named through a hidden label
  const firstLabelId = useId();
  return (
    <div ref={wrapper} className="flex flex-col gap-2">
      <OTPField.Root
        name="code"
        length={LENGTH}
        value={value}
        disabled={disabled}
        role="group"
        aria-label={texts.groupLabel}
        aria-describedby={invalid ? "code-error" : undefined}
        onValueChange={(next, details) => {
          onChange(next);
          if (details.reason === "input-paste" && next.length < LENGTH) onShortPaste();
        }}
        className="grid grid-cols-6 gap-2 sm:gap-2.5"
      >
        {Array.from({ length: LENGTH }, (_, index) => (
          <OTPField.Input
            key={index}
            {...(index === 0
              ? { "aria-labelledby": firstLabelId }
              : { "aria-label": fill(texts.box, { n: index + 1 }) })}
            aria-invalid={invalid || undefined}
            className={cn(
              "h-14 min-w-0 rounded-lg border bg-card text-center text-xl font-semibold text-foreground transition-colors outline-none",
              "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
              invalid ? "border-destructive bg-destructive/10" : "border-input",
            )}
          />
        ))}
      </OTPField.Root>
      <span id={firstLabelId} className="sr-only">
        {fill(texts.box, { n: 1 })}
      </span>
      {error ? (
        <p id="code-error" role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
