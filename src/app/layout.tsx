import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./premium.css";
import "./globals.css";
import { themeScript } from "@/components/theme";

export const metadata: Metadata = {
  title: "CV Tailor & Job Matcher",
  description: "See how well your CV matches a job advert, what's missing, and how to reword it for the role. Free.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0f13" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-ZA" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
