import { AppShell } from "@/components/shell/app-shell";
import { requireMember } from "@/server/auth/guards";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireMember();
  return <AppShell profile={profile}>{children}</AppShell>;
}
