"use client";
// The order of a booklet, sheet by sheet, worked out by the same function that arranges the file.
import Link from "next/link";
import { type CSSProperties, useState } from "react";
import { Choices, Slider } from "@/bench/fields";
import { impose, type Side } from "@/engine/impose";
import { plural, t } from "@/i18n";
import { pathOf } from "@/tools/list";
import { useLocale } from "@/use-locale";

const a5 = { width: 420, height: 595 };
const most = 3;

function Half({ side, back }: { side: Side; back?: boolean }) {
  return (
    <span className="folded" data-back={back || undefined}>
      {side.slots.map(({ page }, index) => (
        <b key={index} data-user-content="">
          {page === null ? "" : page + 1}
        </b>
      ))}
    </span>
  );
}

export function Folding() {
  useLocale();
  const [count, setCount] = useState(12);
  const [binding, setBinding] = useState<"left" | "right">("left");
  const sides = impose(Array.from({ length: count }, () => a5), { kind: "booklet", paper: "double", binding, fold: 0, margin: 0, flip: "short" });
  const sheets = Array.from({ length: sides.length / 2 }, (_, index) => [sides[index * 2], sides[index * 2 + 1]]);
  const empty = sheets.length * 4 - count;
  return (
    <section className="folding" aria-labelledby="folding-title">
      <div className="folding-text">
        <h2 id="folding-title">Fold it, and the pages are in order</h2>
        <p>A booklet is printed in a strange order: the last page lies beside the first. Tell how many pages you have, and see what goes on each sheet.</p>
        <Slider label="Pages in your PDF" value={count} min={4} max={64} onChange={setCount} />
        <Choices
          label="Bound at the"
          value={binding}
          choices={[
            { value: "left", label: "Bound at the left" },
            { value: "right", label: "Bound at the right" },
          ]}
          onChange={setBinding}
        />
        <p className="folding-sum" role="status" data-user-content="">
          {plural(sheets.length, "{count} sheet of paper", "{count} sheets of paper")}
          {empty ? <span>{plural(empty, "{count} page at the end stays empty", "{count} pages at the end stay empty")}</span> : null}
        </p>
        <Link href={pathOf("booklet-pdf")} prefetch={false} className="btn">
          Make a booklet
        </Link>
      </div>
      <ol className="folding-sheets">
        {sheets.slice(0, most).map(([front, back], index) => (
          <li key={index} style={{ "--at": index } as CSSProperties}>
            <h3 data-user-content="">{t("Sheet {number}", { number: index + 1 })}</h3>
            <figure>
              <Half side={front} />
              <figcaption>Front</figcaption>
            </figure>
            <figure>
              <Half side={back} back />
              <figcaption>Back</figcaption>
            </figure>
          </li>
        ))}
        {sheets.length > most ? <li className="more" data-user-content="">{plural(sheets.length - most, "and {count} more sheet", "and {count} more sheets")}</li> : null}
      </ol>
    </section>
  );
}
