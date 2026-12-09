import { AuthLinkRescue } from "@/components/auth/AuthLinkRescue";
import { CookieBanner } from "@/components/consent/CookieBanner";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { QuickContact } from "@/components/layout/QuickContact";
import { SitePopupLoader } from "@/components/flyers/SitePopupLoader";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <AuthLinkRescue />
      <main id="main" className="pb-20 sm:pb-0">
        {children}
      </main>
      <Footer />
      <QuickContact />
      <CookieBanner />
      <SitePopupLoader />
    </>
  );
}
