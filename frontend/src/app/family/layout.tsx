import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Family portal", template: "%s · Chase Care family portal" },
  robots: { index: false, follow: false },
  // Installable as the "ChaseCare Family" app.
  manifest: "/family.webmanifest",
  appleWebApp: { capable: true, title: "ChaseCare Family", statusBarStyle: "default" },
  icons: { apple: "/app-icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#2e0a4d" };
export const dynamic = "force-dynamic";

export default function FamilyRoot({ children }: { children: React.ReactNode }) {
  return children;
}
