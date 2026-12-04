import { signOutFamily } from "@/app/family/actions";
import { FamilyNav } from "@/components/family/FamilyNav";
import { AppHeader } from "@/components/app/AppHeader";
import { AppUpdates } from "@/components/portal/AppUpdates";
import { getSiteSettings } from "@/lib/content";
import { requireFamily } from "@/lib/family/session";

export default async function FamilyLayout({ children }: { children: React.ReactNode }) {
  const [family, settings] = await Promise.all([requireFamily(), getSiteSettings()]);
  return (
    <div className="min-h-screen bg-brand-50/60 pb-[calc(6rem+env(safe-area-inset-bottom))] text-[1.0625rem]">
      <AppHeader home="/family" appName="Family app" personName={family.displayName.replace(/\s*\(.*\)$/, "")} phone={settings.phone ?? null} signOut={signOutFamily} width="max-w-3xl" />
      <main id="main" className="mx-auto max-w-3xl px-4 py-6">
        <p className="sr-only">Signed in as {family.displayName}</p>
        {children}
      </main>
      <AppUpdates app="family" />
      <FamilyNav />
    </div>
  );
}
