import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Tool } from "@/bench/Tool";
import { jsonLdScript } from "@/lib/json-ld";
import { site } from "@/site/info";
import { metaFor } from "@/site/meta";
import { Questions, questionsForSearch } from "@/site/Questions";
import { pathOf, toolOf, tools } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import "@/bench/bench.css";
import "@/site/pages.css";

// Only the known tools exist; anything else is a 404.
export const dynamicParams = false;
export const generateStaticParams = () => tools.map(({ slug }) => ({ tool: slug }));

export async function generateMetadata({ params }: PageProps<"/[tool]">): Promise<Metadata> {
  const tool = toolOf((await params).tool);
  return tool ? metaFor({ title: tool.seoTitle, description: tool.seoDescription, path: pathOf(tool.slug), whole: true, keywords: tool.keywords }) : {};
}

export default async function ToolPage({ params }: PageProps<"/[tool]">) {
  const tool = toolOf((await params).tool);
  if (!tool) notFound();
  const { slug, name, headline, intro, steps, faqs, category, seoDescription } = tool;
  const url = `${site.url}${pathOf(slug)}`;
  const others = tools.filter((one) => one.slug !== slug && one.category === category).slice(0, 6);
  const title = `How to ${headline.charAt(0).toLowerCase()}${headline.slice(1)}`;
  const known = [
    { "@context": "https://schema.org", "@type": "WebApplication", name: `${name} — ${site.name}`, url, applicationCategory: "UtilitiesApplication", operatingSystem: "Any (web browser)", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, description: seoDescription },
    { "@context": "https://schema.org", "@type": "HowTo", name: headline, step: steps.map((text, index) => ({ "@type": "HowToStep", position: index + 1, text })) },
    questionsForSearch(faqs),
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${site.url}/` },
        { "@type": "ListItem", position: 2, name, item: url },
      ],
    },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(known)} />
      <Tool slug={slug} />
      <div className="below">
        <section className="below-how">
          <h2>{title}</h2>
          <p>{intro}</p>
          <ol>
            {steps.map((step) => (
              <li key={step}>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="below-asked">
          <h2>Frequently asked questions</h2>
          <Questions items={faqs} />
        </section>
        <section className="below-more">
          <h2>Related tools</h2>
          <ul>
            {others.map((one) => (
              <li key={one.slug}>
                <Link href={pathOf(one.slug)} prefetch={false}>
                  <Pictogram tool={one.slug} size={40} />
                  <span>{one.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/#tools" prefetch={false}>
            All tools
          </Link>
        </section>
      </div>
    </>
  );
}
