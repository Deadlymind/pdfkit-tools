import type { Metadata } from "next";
import Link from "next/link";

import { FaqList } from "@/components/faq-list";
import { jsonLdScript } from "@/lib/json-ld";
import { GENERAL_FAQS, SITE } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: `Answers about ${SITE.name}: privacy, file limits, supported browsers, and how each free in-browser PDF tool works.`,
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  const toolFaqs = TOOLS.map((tool) => ({
    tool,
    // The privacy question is identical for every tool; it is covered in the general section.
    faqs: tool.faqs.filter((f) => !f.q.startsWith("Are my files uploaded")),
  })).filter((group) => group.faqs.length > 0);

  const all = [...GENERAL_FAQS, ...toolFaqs.flatMap((g) => g.faqs)];

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLdScript({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: all.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        })}
      />
      <h1 className="text-4xl font-semibold tracking-tight">Frequently asked questions</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        {`Everything about how ${SITE.name} works. Can't find an answer? Every tool page has its own FAQ too.`}
      </p>

      <h2 className="mt-12 text-xl font-semibold tracking-tight">General</h2>
      <FaqList faqs={GENERAL_FAQS} className="mt-4" />

      {toolFaqs.map(({ tool, faqs }) => (
        <section key={tool.slug} className="mt-12">
          <h2 className="text-xl font-semibold tracking-tight">
            <Link href={`/${tool.slug}`} className="hover:text-primary">
              {tool.name}
            </Link>
          </h2>
          <FaqList faqs={faqs} className="mt-4" />
        </section>
      ))}
    </div>
  );
}
