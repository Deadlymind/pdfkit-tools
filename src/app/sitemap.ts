import type { MetadataRoute } from "next";

import { SITE } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE.url}/`, changeFrequency: "monthly", priority: 1 },
    ...TOOLS.map((tool) => ({
      url: `${SITE.url}/${tool.slug}/`,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
    { url: `${SITE.url}/faq/`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE.url}/privacy/`, changeFrequency: "yearly", priority: 0.4 },
  ];
}
