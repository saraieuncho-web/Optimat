import { Rail } from "@/components/shell/Rail";
import { getProfile } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  return (
    <div className="grid grid-cols-[60px_1fr] min-h-screen relative z-[1]">
      <Rail profile={profile} />
      <div className="flex flex-col min-w-0">{children}</div>
    </div>
  );
}
