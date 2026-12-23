"use client";
// Why taking text out of a PDF is hard, shown with a real page: the same letters, as stored and as read.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Choices } from "@/bench/fields";
import { Order } from "@/bench/tools/Order";
import { Sheet } from "@/desk/Sheet";
import { samples } from "@/desk/store";
import { storedText } from "@/engine/reading";
import { textsOf } from "@/engine/texts";
import { samplePages, samplePieces } from "@/sample/pieces";
import { pathOf } from "@/tools/list";

const page = 1;
export function Reading() {
  const [way, setWay] = useState<"read" | "stored">("read");
  const read = useMemo(() => samplePages("book")[page], []);
  const texts = useMemo(() => textsOf([read], { paragraphs: true, hyphens: true, heads: false })[0], [read]);
  const stored = useMemo(() => storedText(samplePieces("book", page)), []);
  return (
    <section className="reading" aria-labelledby="reading-title">
      <div className="reading-page">
        <Sheet paper={samples.book} page={page}>
          {way === "read" ? <Order look={read.size} page={read} texts={texts} at={page} /> : null}
        </Sheet>
      </div>
      <div className="reading-text">
        <h2 id="reading-title">Text in the order a person reads it</h2>
        <p>A PDF only knows where each line stands. Copy from two columns, and the lines run into each other. Here the columns are found first, divided words are joined, and paragraphs stay whole.</p>
        <Choices
          label="Order"
          value={way}
          choices={[
            { value: "read", label: "As people read it" },
            { value: "stored", label: "As it stands in the file" },
          ]}
          onChange={setWay}
        />
        <div className="reading-out" data-user-content="" data-way={way} tabIndex={0} role="group" aria-label="Text">
          {way === "read" ? texts.flatMap((text) => text.split("\n\n")).map((text, index) => <p key={index}>{text}</p>) : <p>{stored}</p>}
        </div>
        <Link href={pathOf("pdf-to-text")} prefetch={false} className="btn">
          Get the text from a PDF
        </Link>
      </div>
    </section>
  );
}
