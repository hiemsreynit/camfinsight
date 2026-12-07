import { SettingsFrame } from "@/features/profile-and-business/settings-menu";

export default function SettingsMenuLayout({ children }: LayoutProps<"/settings">) {
  return <SettingsFrame>{children}</SettingsFrame>;
}
