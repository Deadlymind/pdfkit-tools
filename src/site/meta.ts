import type { Metadata } from "next";
import { site } from "./info";

const picture = { url: "/social/en.png", width: 1200, height: 630 };
/** What search engines and other apps show for a page. `path` begins and ends with a slash. */
export function metaFor({ title, description, path, whole = false, keywords }: { title: string; description: string; path: string; /** The title already names the site, or does not have to. Whole titles can be found by whoever translates them. */ whole?: boolean; keywords?: string[] }): Metadata {
  return {
    title: whole ? { absolute: title } : title,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: site.name, title, description, url: path, images: [picture] },
    twitter: { card: "summary_large_image", title, description, images: [picture.url] },
  };
}
