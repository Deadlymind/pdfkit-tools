"use client";
// All tools on one table, with a search that knows what people call them.
import { Search, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { categories, pathOf, tools } from "@/tools/list";
import { Pictogram } from "@/tools/Pictogram";
import { useLocale } from "@/use-locale";

/** Without accents, dots and capitals. A Turkish browser would make "ı" of "I" by itself, and "IMAGE" would not find "image". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ı", "i");

export function Index() {
  useLocale();
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const words = plain(text).split(/\s+/).filter(Boolean);
  const fits = ({ name, tagline, keywords }: (typeof tools)[number]) => {
    const all = plain([name, tagline, ...keywords].flatMap((one) => [one, t(one)]).join(" "));
    return words.every((word) => all.includes(word));
  };
  const found = tools.filter(fits);
  return (
    <section className="index" id="tools" aria-labelledby="tools-title">
      <div className="index-head">
        <h2 id="tools-title">Everything you can do with it</h2>
        <div className="search" role="search">
          <Search size={19} aria-hidden="true" />
          <input
            ref={field}
            type="search"
            data-search-field=""
            value={text}
            placeholder={t("Search the tools")}
            aria-label={t("Search the tools")}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setText("");
            }}
          />
          {text ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={t("Clear search")}
              title={t("Clear search")}
              onClick={() => {
                setText("");
                field.current?.focus();
              }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      <p className="hidden-text" role="status" data-user-content="">
        {words.length ? plural(found.length, "{count} tool found", "{count} tools found") : ""}
      </p>
      {found.length ? (
        categories.map(({ id, label }) => {
          const here = found.filter(({ category }) => category === id);
          return here.length ? (
            <div key={id} className="index-group">
              <h3>{label}</h3>
              <ul>
                {here.map(({ slug, name, tagline }) => (
                  <li key={slug}>
                    <Link href={pathOf(slug)} prefetch={false}>
                      <Pictogram tool={slug} size={52} />
                      <span>
                        <strong>{name}</strong>
                        <small>{tagline}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null;
        })
      ) : (
        <p className="nothing" data-user-content="">
          {t("No tool fits “{text}”. Try “split”, “image” or “margins”.", { text: text.trim() })}
        </p>
      )}
    </section>
  );
}
