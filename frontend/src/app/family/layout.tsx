import type { Metadata, Viewport } from "next";
import { startupImages } from "@/lib/pwa/splash";

export const metadata: Metadata = {
  title: { default: "Family portal", template: "%s · Chase Care family portal" },
  robots: { index: false, follow: false },
  // Installable as the "ChaseCare Family" app.
  manifest: "/family.webmanifest",
  appleWebApp: { capable: true, title: "ChaseCare Family", statusBarStyle: "default", startupImage: startupImages("family") },
  icons: { apple: "/app-icons/family-apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default function FamilyRoot({ children }: { children: React.ReactNode }) {
  return children;
}
