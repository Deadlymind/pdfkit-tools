import { ArrowRight, Cpu, EyeOff, Infinity as InfinityIcon, ShieldCheck, WifiOff, Zap } from "lucide-react";
import Link from "next/link";

import { FaqList } from "@/components/faq-list";
import { ToolCard } from "@/components/tool-card";
import { Button } from "@/components/ui/button";
import { jsonLdScript } from "@/lib/json-ld";
import { GENERAL_FAQS, SITE } from "@/lib/site";
import { CATEGORY_LABELS, TOOLS, type ToolCategory } from "@/lib/tools";

const CATEGORIES: { id: ToolCategory; blurb: string }[] = [
  { id: "organize", blurb: "Combine, split and rearrange pages." },
  { id: "convert", blurb: "Move between images and PDF." },
  { id: "edit", blurb: "Number, stamp and describe your documents." },
];

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Private by design",
    body: "Documents are processed inside your browser tab. There is no upload, no server-side copy and no account.",
  },
  {
    icon: Zap,
    title: "Fast, no waiting",
    body: "No upload or download queue. Work starts the moment you drop a file and finishes at the speed of your device.",
  },
  {
    icon: WifiOff,
    title: "Works offline",
    body: "Once a tool page has loaded, you can disconnect from the internet and keep working.",
  },
  {
    icon: InfinityIcon,
    title: "Free, no limits",
    body: "No sign-up, no watermarks added to your output, no daily quotas. Just tools that do the job.",
  },
];

export default function HomePage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: GENERAL_FAQS.slice(0, 5).map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  const siteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE.name,
    url: SITE.url,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any (web browser)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: SITE.description,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLdScript([siteJsonLd, faqJsonLd])}
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" aria-hidden />
        <div
          className="absolute -top-40 left-1/2 h-[480px] w-[880px] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
          aria-hidden
        />
        <div className="relative mx-auto max-w-7xl px-4 pt-20 pb-20 text-center sm:px-6 sm:pt-28 sm:pb-24">
          <p className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="size-1.5 rounded-full bg-success" aria-hidden />
            100% in-browser · Your files never leave your device
          </p>
          <h1 className="mx-auto max-w-4xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
            Every PDF tool you need. <span className="text-primary">None of the uploading.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
            Merge, split, reorder, rotate, convert, number and watermark PDFs — free, fast and completely private.
            Everything runs locally in your browser.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-12 px-6 text-base shadow-lg shadow-primary/25">
              <Link href="/merge-pdf">
                Merge PDF files <ArrowRight className="rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <Link href="#tools">{`Browse all ${TOOLS.length} tools`}</Link>
            </Button>
          </div>
          <ul className="mx-auto mt-12 flex max-w-2xl flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <EyeOff className="size-4 text-primary" aria-hidden /> No uploads
            </li>
            <li className="flex items-center gap-2">
              <Cpu className="size-4 text-primary" aria-hidden /> Processed on your device
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> No sign-up
            </li>
          </ul>
        </div>
      </section>

      {/* Tools */}
      <section id="tools" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="mb-12 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight">All PDF tools</h2>
          <p className="mt-3 text-muted-foreground">
            Pick a tool to get started. Each one opens a focused workspace with previews of your pages.
          </p>
        </div>
        <div className="space-y-14">
          {CATEGORIES.map(({ id, blurb }) => (
            <div key={id}>
              <div className="mb-5 flex items-baseline gap-3 border-b pb-3">
                <h3 className="text-lg font-semibold tracking-tight">{CATEGORY_LABELS[id]}</h3>
                <p className="text-sm text-muted-foreground">{blurb}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {TOOLS.filter((t) => t.category === id).map((tool) => (
                  <ToolCard key={tool.slug} tool={tool} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy pillars */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-balance">
              Your documents stay <span className="text-primary">yours</span>.
            </h2>
            <p className="mt-4 text-muted-foreground">
              Most online PDF tools upload your files to their servers. {SITE.name} doesn&apos;t have servers that
              could receive them: it&apos;s a static web app, and every operation runs with JavaScript on your device.
            </p>
            <Button asChild variant="link" className="mt-4 h-auto px-0 text-base">
              <Link href="/privacy">
                How we protect your privacy <ArrowRight className="rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border bg-card p-6">
                <Icon className="size-6 text-primary" aria-hidden />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <h2 className="text-center text-3xl font-semibold tracking-tight">Frequently asked questions</h2>
        <FaqList faqs={GENERAL_FAQS.slice(0, 5)} className="mt-10" />
        <div className="mt-8 text-center">
          <Button asChild variant="outline">
            <Link href="/faq">See all questions</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
