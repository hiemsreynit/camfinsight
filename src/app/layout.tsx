import type { Metadata } from "next";
import { Kantumruy_Pro, Mulish, Poppins } from "next/font/google";
import { sidebarScript } from "@/lib/sidebar-state";
import { themeScript } from "@/lib/theme";
import { StaleDeployGuard } from "@/components/shared/stale-deploy-guard";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

// Khmer text: Poppins has no Khmer letters, so they fall back to this (English text keeps Poppins).
// Only Medium and SemiBold are loaded: Kantumruy Pro's Regular has thin, sharp strokes, and with no
// 400 the browser draws normal Khmer text in 500 (CSS font matching), while semibold stays 600.
const khmer = Kantumruy_Pro({
  variable: "--font-khmer",
  subsets: ["khmer"],
  weight: ["500", "600"],
});

const mulish = Mulish({
  variable: "--font-mulish",
  subsets: ["latin"],
  weight: ["600"],
});

// Each page sets its own description; this is the title other routes fall back to
export const metadata: Metadata = {
  title: "CamFinSight",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${poppins.variable} ${khmer.variable} ${mulish.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: sidebarScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <StaleDeployGuard />
        {children}
      </body>
    </html>
  );
}
