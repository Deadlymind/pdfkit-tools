import { Desk } from "@/home/Desk";
import { Folding } from "@/home/Folding";
import { Index } from "@/home/Index";
import { Reading } from "@/home/Reading";
import { Staying } from "@/home/Staying";
import { jsonLdScript } from "@/lib/json-ld";
import { site } from "@/site/info";
import { pathOf, tools } from "@/tools/list";
import "@/bench/bench.css";
import "@/home/home.css";

const known = [
  { "@context": "https://schema.org", "@type": "WebSite", name: site.name, url: `${site.url}/`, description: site.description },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: site.name,
    url: `${site.url}/`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any (web browser)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: site.description,
    featureList: tools.map(({ name }) => name),
  },
  { "@context": "https://schema.org", "@type": "ItemList", itemListElement: tools.map(({ slug, name }, index) => ({ "@type": "ListItem", position: index + 1, name, url: `${site.url}${pathOf(slug)}` })) },
];

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(known)} />
      <Desk />
      <Index />
      <Folding />
      <Reading />
      <Staying />
    </>
  );
}
