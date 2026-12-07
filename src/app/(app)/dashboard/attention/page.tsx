import type { Metadata } from "next";
import { AttentionScreen } from "@/features/dashboard/attention-screen";
import { pageTitles } from "@/features/dashboard/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.attention };

export default function DashboardAttentionPage() {
  return <AttentionScreen />;
}
