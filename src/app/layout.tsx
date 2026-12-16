import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Mukta } from "next/font/google";
import "./globals.css";

/** Display: condensed Bricolage (wdth axis) for names, bands, totals. */
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: "variable",
  axes: ["wdth", "opsz"],
  display: "swap",
});

/** UI text: Mukta; has a Devanagari cut for when Hindi lands (i18n-ready). */
const mukta = Mukta({
  variable: "--font-mukta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Restro", template: "%s · Restro" },
  description: "Scan, order and call a waiter from your table.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f6f5f1",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${mukta.variable} h-full antialiased`}>
      <body className="min-h-dvh bg-stock text-key">{children}</body>
    </html>
  );
}
