import type { Metadata, Viewport } from "next";
import { startupImages } from "@/lib/pwa/splash";

export const metadata: Metadata = {
  title: { default: "Care worker portal", template: "%s · Chase Care worker portal" },
  robots: { index: false, follow: false },
  // Installable as the "My ChaseCare" app on care workers' phones.
  manifest: "/portal.webmanifest",
  appleWebApp: { capable: true, title: "My ChaseCare", statusBarStyle: "default", startupImage: startupImages("worker") },
  icons: { apple: "/app-icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default function PortalRoot({ children }: { children: React.ReactNode }) {
  return children;
}
