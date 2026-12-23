import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const overpass = localFont({
  src: [
    { path: "../fonts/Overpass_400Regular.ttf", weight: "400" },
    { path: "../fonts/Overpass_600SemiBold.ttf", weight: "600" },
    { path: "../fonts/Overpass_800ExtraBold.ttf", weight: "800" },
  ],
  variable: "--font-overpass",
});

export const metadata: Metadata = {
  title: { default: "Lead board: a reply for every enquiry, and follow-ups until they book", template: "%s | Harrow & Pike Roofing" },
  description: "Replies to every enquiry at once, follows up until the visit is booked, and keeps each job on one board. Try the demo without signing up.",
};
export const viewport: Viewport = { themeColor: "#d3d9de" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={overpass.variable}>
      <body className="flex min-h-svh flex-col font-sans text-[1.0625rem] antialiased">
        {children}
        <footer className="mx-auto w-full max-w-[90rem] px-4 py-8 text-sm text-muted sm:px-6">
          <p><strong className="font-semibold text-ink">Concept project.</strong> Harrow & Pike Roofing, its team and its customers are invented. Nothing is sent to anyone. Your demo is private to you and deleted within 25 hours. Use made-up details.</p>
        </footer>
      </body>
    </html>
  );
}
