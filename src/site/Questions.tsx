import { Plus } from "lucide-react";

/** Questions that open one by one. The answers are in the page from the start, for search engines and for Ctrl+F. */
export function Questions({ items, open }: { items: readonly { q: string; a: string }[]; open?: boolean }) {
  return (
    <div className="questions">
      {items.map(({ q, a }, index) => (
        <details key={q} open={open && index === 0}>
          <summary>
            <span>{q}</span>
            <Plus size={20} aria-hidden="true" />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
export const questionsForSearch = (items: readonly { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});
