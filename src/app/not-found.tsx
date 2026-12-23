import type { Metadata } from "next";
import Link from "next/link";
import { pathOf, tools } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import "@/site/pages.css";

export const metadata: Metadata = { title: { absolute: "Page not found | PDFKit Tools" }, robots: { index: false } };

export default function NotFound() {
  return (
    <div className="plain lost">
      <header>
        <h1>This page fell off the desk</h1>
        <p>The address leads nowhere. Every tool is still in its place.</p>
      </header>
      <ul>
        {tools.map(({ slug, name }) => (
          <li key={slug}>
            <Link href={pathOf(slug)} prefetch={false}>
              <Pictogram tool={slug} size={36} />
              <span>{name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/" prefetch={false} className="btn main">
        Go to the desk
      </Link>
    </div>
  );
}
