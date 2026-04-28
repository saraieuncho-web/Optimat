import { Rail } from "@/components/shell/Rail";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[60px_1fr] min-h-screen relative z-[1]">
      <Rail />
      <div className="flex flex-col min-w-0">{children}</div>
    </div>
  );
}
