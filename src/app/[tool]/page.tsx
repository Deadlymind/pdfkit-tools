import { ChevronRight, Cpu, EyeOff, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FaqList } from "@/components/faq-list";
import { ToolCard } from "@/components/tool-card";
import { ToolApp } from "@/components/tools/tool-app";
import { jsonLdScript } from "@/lib/json-ld";
import { SITE } from "@/lib/site";
import { CATEGORY_LABELS, getRelatedTools, getTool, TOOLS } from "@/lib/tools";

// Only the known tools exist; anything else is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ tool: tool.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[tool]">): Promise<Metadata> {
  const { tool: slug } = await params;
  const tool = getTool(slug);
  if (!tool) return {};
  return {
    title: { absolute: tool.seoTitle },
    description: tool.seoDescription,
    keywords: tool.keywords,
    alternates: { canonical: `/${tool.slug}` },
    openGraph: {
      title: tool.seoTitle,
      description: tool.seoDescription,
      url: `/${tool.slug}`,
      type: "website",
    },
    twitter: { card: "summary", title: tool.seoTitle, description: tool.seoDescription },
  };
}

export default async function ToolPage({ params }: PageProps<"/[tool]">) {
  const { tool: slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();
  const Icon = tool.icon;
  const related = getRelatedTools(tool.slug);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${tool.name} — ${SITE.name}`,
      url: `${SITE.url}/${tool.slug}/`,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any (web browser)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      description: tool.seoDescription,
    },
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: tool.headline,
      step: tool.steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: tool.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE.url },
        { "@type": "ListItem", position: 2, name: tool.name, item: `${SITE.url}/${tool.slug}/` },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(jsonLd)} />

      <section className="relative border-b">
        <div className="bg-grid absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)] opacity-60" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 sm:pt-10">
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1 text-sm text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              Home
            </Link>
            <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
            <Link href="/#tools" className="hover:text-foreground">
              {CATEGORY_LABELS[tool.category]}
            </Link>
            <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
            <span className="text-foreground" aria-current="page">
              {tool.name}
            </span>
          </nav>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
              <Icon className="size-7" aria-hidden />
            </span>
            <div className="max-w-3xl">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{tool.headline}</h1>
              <p className="mt-3 text-pretty text-muted-foreground sm:text-lg">{tool.intro}</p>
              <ul className="mt-5 flex flex-wrap gap-2 text-xs font-medium">
                {[
                  { icon: EyeOff, label: "No upload" },
                  { icon: Cpu, label: "Runs in your browser" },
                  { icon: ShieldCheck, label: "Free, no sign-up" },
                ].map(({ icon: BadgeIcon, label }) => (
                  <li key={label} className="flex items-center gap-1.5 rounded-full border bg-background px-3 py-1">
                    <BadgeIcon className="size-3.5 text-primary" aria-hidden />
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10" aria-label={`${tool.name} workspace`}>
        <ToolApp slug={tool.slug} />
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight">{`How to ${tool.headline.charAt(0).toLowerCase() + tool.headline.slice(1)}`}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {tool.steps.map((step, i) => (
            <li key={step} className="rounded-2xl border bg-card p-6">
              <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-primary">
                {i + 1}
              </span>
              <p className="mt-4 text-sm leading-relaxed">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{`${tool.name} FAQ`}</h2>
          <FaqList faqs={tool.faqs} className="mt-6" />
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Related tools</h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {related.map((t) => (
              <ToolCard key={t.slug} tool={t} className="p-4" />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
