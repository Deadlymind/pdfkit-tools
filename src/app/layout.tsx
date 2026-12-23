import type { Metadata, Viewport } from "next";
import { Wix_Madefor_Display, Wix_Madefor_Text } from "next/font/google";
import type { ReactNode } from "react";
import { early } from "@/desk/early";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { Frame } from "@/site/Frame";
import { site } from "@/site/info";
import { LanguageRuntime } from "./language";
import "@/site/base.css";
import "@/site/frame.css";

const display = Wix_Madefor_Display({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const text = Wix_Madefor_Text({ subsets: ["latin"], variable: "--font-text", display: "swap" });

const picture = { url: "/social/en.png", width: 1200, height: 630 };
export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — Free, Private PDF Tools in Your Browser`, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  keywords: ["pdf tools", "merge pdf", "split pdf", "jpg to pdf", "pdf to jpg", "private pdf editor", "offline pdf"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: site.name, title: `${site.name} — Free, Private PDF Tools`, description: site.description, url: "/", images: [picture] },
  twitter: { card: "summary_large_image", title: `${site.name} — Free, Private PDF Tools`, description: site.description, images: [picture.url] },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#dfe5f0" },
    { media: "(prefers-color-scheme: dark)", color: "#161c2e" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${text.variable}`}>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <script dangerouslySetInnerHTML={{ __html: early }} />
        <Frame>{children}</Frame>
        <LanguageRuntime />
      </body>
    </html>
  );
}
