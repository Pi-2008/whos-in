import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "WHO'S IN", description: "Find your people. Build things together." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f1226" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
