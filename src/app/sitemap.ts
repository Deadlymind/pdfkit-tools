import type { MetadataRoute } from "next";
import { site } from "@/site/info";
import { pathOf, tools } from "@/tools/list";

export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, changeFrequency: "monthly" | "yearly" = "monthly") => ({ url: `${site.url}${path}`, changeFrequency, priority });
  return [page("/", 1), ...tools.map(({ slug }) => page(pathOf(slug), 0.9)), page("/faq/", 0.5), page("/privacy/", 0.4, "yearly")];
}
