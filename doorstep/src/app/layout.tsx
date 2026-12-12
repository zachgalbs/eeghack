import type { Metadata } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/app/providers";
import "./globals.css";

// Ronzino, Absans and Necto Mono: Collletttivo. Patriot: Republish. All SIL OFL, see src/fonts.
const sans = localFont({ variable: "--font-sans-doorstep", src: [{ path: "../fonts/Ronzino-Regular.woff2", weight: "400" }, { path: "../fonts/Ronzino-Medium.woff2", weight: "500 700" }] });
const display = localFont({ variable: "--font-display", src: "../fonts/Absans-Regular.woff2" });
const mono = localFont({ variable: "--font-mono-doorstep", src: "../fonts/NectoMono-Regular.woff2" });
const poster = localFont({ variable: "--font-poster", src: [{ path: "../fonts/Patriot-Regular.woff2", weight: "400" }, { path: "../fonts/Patriot-Bold.woff2", weight: "700" }] });

export const metadata: Metadata = {
  title: "Doorstep · restaurant field tool",
  description: "Hackathon prototype: find, pitch, prove and onboard neighborhood restaurants.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable} ${poster.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
