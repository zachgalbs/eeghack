import type { Metadata, Viewport } from "next";
import { Besley } from "next/font/google";
import localFont from "next/font/local";
import { BackendBanner } from "@/components/ui";
import "./globals.css";

// Besley, a Clarendon: Google Fonts, SIL OFL, self-hosted by next/font. Ronzino and Necto Mono: Collletttivo, SIL OFL, see src/fonts.
const sans = localFont({ variable: "--font-sans-doorstep", src: [{ path: "../fonts/Ronzino-Regular.woff2", weight: "400" }, { path: "../fonts/Ronzino-Medium.woff2", weight: "500 700" }] });
const display = Besley({ variable: "--font-display-doorstep", subsets: ["latin"], display: "swap" });
const mono = localFont({ variable: "--font-mono-doorstep", src: "../fonts/NectoMono-Regular.woff2" });
export const metadata: Metadata = {
  title: "Doorstep",
  description: "Find the restaurants worth a visit, research them, and hand the owner a pitch built from their own data.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f8fbf0" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <BackendBanner />
        {children}
      </body>
    </html>
  );
}
