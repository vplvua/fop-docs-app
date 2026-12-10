import { Toaster } from "sonner";

import { TopBar } from "../components/top-bar";

// Every page under this layout reads the database (TopBar queue counter at the
// very least) and sits behind auth, so nothing here may be prerendered at build
// time: the build has no database access and a static page would freeze a
// build-time snapshot of the data.
export const dynamic = "force-dynamic";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <TopBar />
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      {/* Per-type colours are themed in globals.css via [data-sonner-toast][data-type=…]. */}
      <Toaster position="bottom-right" />
    </div>
  );
}
