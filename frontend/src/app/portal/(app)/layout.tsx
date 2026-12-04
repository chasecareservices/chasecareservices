import { signOutWorker } from "@/app/portal/actions";
import { AppHeader } from "@/components/app/AppHeader";
import { AppUpdates } from "@/components/portal/AppUpdates";
import { PortalNav } from "@/components/portal/PortalNav";
import { getSiteSettings } from "@/lib/content";
import { requireWorker } from "@/lib/portal/session";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [worker, settings] = await Promise.all([requireWorker(), getSiteSettings()]);
  return (
    <div className="min-h-screen bg-brand-50/60 pb-[calc(7rem+env(safe-area-inset-bottom))] text-[1.0625rem]">
      <AppHeader home="/portal" appName="Care worker app" personName={worker.displayName.replace(/\s*\(.*\)$/, "")} phone={settings.phone ?? null} signOut={signOutWorker} width="max-w-xl" />
      <main id="main" className="mx-auto max-w-xl px-4 py-6">
        <p className="sr-only">Signed in as {worker.displayName}</p>
        {children}
      </main>
      <AppUpdates />
      <PortalNav />
    </div>
  );
}
