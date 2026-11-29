import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Care worker portal", template: "%s · Chase Care worker portal" },
  robots: { index: false, follow: false },
  // Installable as the "My ChaseCare" app on care workers' phones.
  manifest: "/portal.webmanifest",
  appleWebApp: { capable: true, title: "My ChaseCare", statusBarStyle: "default" },
  icons: { apple: "/app-icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#2e0a4d" };
export const dynamic = "force-dynamic";

export default function PortalRoot({ children }: { children: React.ReactNode }) {
  return children;
}
