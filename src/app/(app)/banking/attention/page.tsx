import type { Metadata } from "next";
import { pageTitles } from "@/features/banking/content";
import { AttentionScreen } from "@/features/banking/needs-attention";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.attention };

export default function NeedsAttentionPage() {
  return <AttentionScreen />;
}
