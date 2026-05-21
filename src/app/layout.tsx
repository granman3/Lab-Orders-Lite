import type { Metadata } from "next";
import { Manrope, Fraunces } from "next/font/google";
import { MobileTopBar, Sidebar } from "@/components/sidebar";
import "./globals.css";

const sans = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["SOFT", "WONK"],
});

export const metadata: Metadata = {
  title: "Lab Orders Lite",
  description: "A clinical management MVP for patients, lab tests, and orders.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="font-sans min-h-screen bg-background text-foreground antialiased">
        <Sidebar />
        {/* lg:pl-60 reserves space for the permanent expanded sidebar. */}
        <div className="min-h-screen lg:pl-60">
          <MobileTopBar />
          <main className="px-6 lg:px-10 py-8 lg:py-10 max-w-[1280px]">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
