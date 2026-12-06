import { UserProvider } from "@/components/providers/user";
import { BottomNav } from "@/components/layout/bottom-nav";
import { Sidebar } from "@/components/layout/sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <UserProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[12px] focus:bg-card focus:p-3">
        Skip to content
      </a>
      <Sidebar />
      <div className="lg:pl-[248px]">
        <main
          id="main"
          className="mx-auto min-h-dvh w-full max-w-[720px] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-4 lg:max-w-[1192px] lg:px-8 lg:pb-12 lg:pt-8"
        >
          {children}
        </main>
      </div>
      <BottomNav />
    </UserProvider>
  );
}
