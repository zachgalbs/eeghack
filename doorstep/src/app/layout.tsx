import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { BackendBanner } from "@/components/ui";
import "./globals.css";

// Ronzino, Absans and Necto Mono: Collletttivo. Patriot: Republish. All SIL OFL, see src/fonts.
const sans = localFont({ variable: "--font-sans-doorstep", src: [{ path: "../fonts/Ronzino-Regular.woff2", weight: "400" }, { path: "../fonts/Ronzino-Medium.woff2", weight: "500 700" }] });
const display = localFont({ variable: "--font-display-doorstep", src: "../fonts/Absans-Regular.woff2" });
const mono = localFont({ variable: "--font-mono-doorstep", src: "../fonts/NectoMono-Regular.woff2" });
const poster = localFont({ variable: "--font-poster-doorstep", src: [{ path: "../fonts/Patriot-Regular.woff2", weight: "400" }, { path: "../fonts/Patriot-Bold.woff2", weight: "700" }] });
export const metadata: Metadata = {
  title: "Doorstep",
  description: "Find the restaurants worth a visit, research them, and hand the owner a pitch built from their own data.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7fcfb" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable} ${poster.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <BackendBanner />
        {children}
      </body>
    </html>
  );
}
