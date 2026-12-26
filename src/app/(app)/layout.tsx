import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { UserRoleProvider } from "@/lib/user-role-context";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <UserRoleProvider>
      <div className="flex h-dvh w-full overflow-hidden bg-[#e9ebe7]">
        <Sidebar />

        {/* Scrollable main content */}
        <main className="scrollbar-slim min-w-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-[#e9ebe7]/85 px-3 pt-3 pb-2 backdrop-blur-sm sm:px-5 sm:pt-4 sm:pb-3">
            <TopBar />
          </div>
          <div className="flex flex-col gap-4 px-3 pt-2 pb-28 sm:px-5 md:pb-8">{children}</div>
        </main>
      </div>
    </UserRoleProvider>
  );
}
