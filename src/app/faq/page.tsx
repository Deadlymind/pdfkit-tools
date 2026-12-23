import type { Metadata } from "next";
import Link from "next/link";
import { jsonLdScript } from "@/lib/json-ld";
import { questions } from "@/site/info";
import { metaFor } from "@/site/meta";
import { Questions, questionsForSearch } from "@/site/Questions";
import "@/site/pages.css";

export const metadata: Metadata = metaFor({ title: "Frequently Asked Questions | PDFKit Tools", whole: true, description: "How PDFKit Tools works, what happens to your files, which PDFs it can open, and what it cannot do.", path: "/faq/" });

export default function Faq() {
  return (
    <div className="plain">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(questionsForSearch(questions))} />
      <header>
        <h1>Frequently asked questions</h1>
        <p>About your files, about the PDFs that work here, and about what comes out.</p>
      </header>
      <Questions items={questions} open />
      <p>
        <Link href="/#tools" prefetch={false}>
          All tools
        </Link>
      </p>
    </div>
  );
}
