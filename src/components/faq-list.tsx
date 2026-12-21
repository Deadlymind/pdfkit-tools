import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export function FaqList({
  faqs,
  className,
}: {
  faqs: ReadonlyArray<{ q: string; a: string }>;
  className?: string;
}) {
  return (
    <Accordion type="multiple" className={cn("rounded-2xl border bg-card px-5", className)}>
      {faqs.map((faq) => (
        <AccordionItem key={faq.q} value={faq.q}>
          <AccordionTrigger className="text-start text-base font-medium">{faq.q}</AccordionTrigger>
          <AccordionContent className="leading-relaxed text-muted-foreground">{faq.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
