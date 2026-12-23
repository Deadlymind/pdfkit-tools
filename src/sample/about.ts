// What is known about the two sample documents before their files exist. A test compares it with the files.
import type { Info } from "@/engine/info";

export type Sample = "book" | "letter";

export const about = {
  book: {
    file: "how-to-refold-a-map.pdf",
    title: "How to refold a map",
    author: "Olive Marrow",
    subject: "A field guide in eight pages",
    keywords: ["maps", "folding", "wind"],
    creator: "Lintel & Sons, second-hand typewriter",
    company: "Lintel & Sons, Port Lintel",
    pages: 8,
    /** Bytes. */
    size: 10_031,
    words: 529,
    /** Pages whose text runs up the side, counted from 0, and how far they have to be turned. */
    sideways: [{ page: 4, turn: 90 }],
    /** The bookmarks, with their pages counted from 0. */
    chapters: [
      { title: "Why it never works", page: 1 },
      { title: "Six folds, in order", page: 2 },
      { title: "Who folded it wrong", page: 4 },
      { title: "Emergency folds", page: 5 },
      { title: "Declaration of surrender", page: 7 },
    ],
  },
  letter: { file: "letter-from-the-map.pdf", title: "A letter from the map", author: "The map", pages: 2, size: 2278, words: 94, sideways: [], chapters: [] },
};

const written = Date.UTC(2026, 8, 1, 10, 30);
const { book, letter } = about;
/** What the samples say about themselves. */
export const cards: Record<Sample, Info> = {
  book: { title: book.title, author: book.author, subject: book.subject, keywords: book.keywords.join(" "), creator: book.creator, producer: "PDFKit", created: written, modified: written, others: [{ name: "Company", value: book.company }], packet: false },
  letter: { title: letter.title, author: letter.author, subject: "", keywords: "", creator: "pdf-lib (https://github.com/Hopding/pdf-lib)", producer: "PDFKit", created: written, modified: written, others: [], packet: false },
};
