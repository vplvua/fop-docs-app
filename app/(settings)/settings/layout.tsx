import Link from "next/link";

import { TopBar } from "../../components/top-bar";

const SETTINGS_NAV = [
  { href: "/settings/tariffs", label: "Тарифи" },
  { href: "/settings/sms-prices", label: "Ціни СМС" },
  { href: "/settings/patterns", label: "Патерни" },
  { href: "/settings/sms-keywords", label: "Ключові слова СМС" },
  { href: "/settings/transit-edrpou", label: "Транзитні ЄДРПОУ" },
  { href: "/settings/integrations", label: "Інтеграції" },
  { href: "/settings/requisites", label: "Реквізити" },
] as const;

// Every page under this layout reads the database (TopBar queue counter at the
// very least) and sits behind auth, so nothing here may be prerendered at build
// time: the build has no database access and a static page would freeze a
// build-time snapshot of the data.
export const dynamic = "force-dynamic";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <TopBar />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <h1 className="mb-6 text-heading-2 text-foreground">Налаштування</h1>
          <div className="flex gap-8">
            <nav className="flex w-48 shrink-0 flex-col gap-1">
              {SETTINGS_NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="min-w-0 flex-1">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
