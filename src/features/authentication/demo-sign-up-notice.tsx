import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { demo } from "./content";
import { headingClass, subheadingClass } from "./form-utils";

/** The sign-up page in demo mode: accounts can't be created, so it points to the demo sign-in. */
export function DemoSignUpNotice() {
  return (
    <div>
      <h1 className={headingClass}>{demo.signUpTitle}</h1>
      <p className={subheadingClass}>{demo.signUpBody}</p>
      <Link href="/sign-in" className={cn(buttonVariants({ size: "lg" }), "mt-6 w-full")}>
        {demo.signUpAction}
      </Link>
    </div>
  );
}
