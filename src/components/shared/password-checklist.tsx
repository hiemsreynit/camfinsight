import { CheckIcon } from "lucide-react";
import { passwordChecks, type PasswordIdentity } from "@/lib/password-policy";

export type PasswordTexts = {
  show: string;
  hide: string;
  rulesHeading: string;
  rules: { length: string; upper: string; lower: string; number: string; special: string; identity: string; identityEmailOnly: string };
};

export function PasswordChecklist({
  password,
  identity,
  emailOnly = false,
  texts,
  compact = false,
}: {
  password: string;
  identity: PasswordIdentity;
  emailOnly?: boolean;
  texts: PasswordTexts;
  /** One wrapping row of the three rules, for a page that has to stay short */
  compact?: boolean;
}) {
  const checks = passwordChecks(password, identity);
  const items = [
    { key: "length", text: texts.rules.length, met: checks.length },
    {
      key: "complexity",
      text: "Uppercase, lowercase, number & special character",
      met: checks.upper && checks.lower && checks.number && checks.special,
    },
    {
      key: "identity",
      text: emailOnly ? texts.rules.identityEmailOnly : texts.rules.identity,
      met: password !== "" && checks.identity,
    },
  ];
  const metCount = items.filter((item) => item.met).length;
  const allMet = metCount === items.length;

  if (compact) {
    return (
      <ul aria-label={texts.rulesHeading} className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-snug">
        {items.map((item) => (
          <li
            key={item.key}
            data-rule={item.key}
            data-met={item.met}
            className="flex items-center gap-1.5 text-muted-foreground transition-colors data-[met=true]:text-foreground"
          >
            {item.met ? (
              <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center rounded-full bg-success/15 text-success">
                <CheckIcon className="size-2 stroke-[3]" />
              </span>
            ) : (
              <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full border border-muted-foreground/40" />
            )}
            <span>{item.key === "complexity" ? "Upper, lower, number & symbol" : item.text}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-labelledby="password-rules" className="mt-1.5 rounded-lg border bg-muted/35 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 id="password-rules" className="text-xs font-medium text-muted-foreground">
          {texts.rulesHeading}
        </h3>
        <span className="text-xs font-medium tabular-nums text-muted-foreground">
          {metCount}/{items.length}
        </span>
      </div>
      <div aria-hidden="true" className="mb-2.5 grid grid-cols-3 gap-1.5">
        {items.map((item, index) => (
          <span
            key={item.key}
            className={`h-1 rounded-full transition-colors duration-200 ${
              index < metCount ? (allMet ? "bg-success" : "bg-primary") : "bg-border"
            }`}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5 text-xs leading-snug">
        {items.map((item) => (
          <li
            key={item.key}
            data-rule={item.key}
            data-met={item.met}
            className="flex items-center gap-2 text-muted-foreground transition-colors data-[met=true]:text-foreground"
          >
            {item.met ? (
              <span
                aria-hidden="true"
                className="grid size-4 shrink-0 place-items-center rounded-full bg-success/15 text-success"
              >
                <CheckIcon className="size-2.5 stroke-[2.75]" />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="size-4 shrink-0 rounded-full border border-muted-foreground/40"
              />
            )}
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
