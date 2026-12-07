import { redirect } from "next/navigation";

/** Scenarios live on the Forecasting page's What-if tab now; old links and notifications land there */
export default function ScenariosRedirect() {
  redirect("/forecasting?tab=what-if");
}
