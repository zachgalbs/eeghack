import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { BackendBanner } from "@/components/ui";
import "./globals.css";

// Inter: Google Fonts, SIL OFL, self-hosted by next/font. The one typeface on every screen.
const sans = Inter({ variable: "--font-sans-doorstep", subsets: ["latin"], display: "swap" });
export const metadata: Metadata = {
  title: "Doorstep",
  description: "Find the restaurants worth a visit, research them, and hand the owner a pitch built from their own data.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f6f3" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <BackendBanner />
        {children}
      </body>
    </html>
  );
}
