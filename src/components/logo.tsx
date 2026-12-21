import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M10 7.5h8.5L23 12v12.5a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z" fill="#fff" />
      <path d="M18.5 7.5V11a1 1 0 0 0 1 1H23" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" />
      <path d="M12.5 16h7M12.5 19h7M12.5 22h4.5" stroke="oklch(0.555 0.215 27)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span translate="no" dir="ltr" className={cn("flex items-center gap-1.5 sm:gap-2.5", className)}>
      <LogoMark />
      <span className="text-[0.95rem] sm:text-[1.05rem] font-semibold tracking-tight">
        PDFKit <span className="text-primary">Tools</span>
      </span>
    </span>
  );
}
