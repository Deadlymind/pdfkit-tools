![PDFKit: the eight pages of a small book spread out on a desk, and beside them the tools that fit the file](.github/screenshot.jpg)

# PDFKit Tools

**[pdfkit.deadlymind.com](https://pdfkit.deadlymind.com)**

A desk for PDF files. Put a PDF on it, and its pages spread out as real pages: they can be turned, sorted, cut, numbered and stamped, and every tool shows what it would do before anything is saved. Everything happens in the browser: there is no server, no account and no upload.

## Tools

| Tool | Address | What it does |
| --- | --- | --- |
| Merge PDF | `/merge-pdf/` | Puts several PDFs one after the other, with page ranges for each, a bookmark for every file and, if wanted, each file on a new sheet |
| Split PDF | `/split-pdf/` | Cuts at ranges, every N pages, every page or at the bookmarks, or with the scissors between two pages |
| Extract Pages | `/extract-pages/` | Saves chosen pages as one PDF or as one PDF each |
| Delete Pages | `/delete-pages/` | Removes pages, and everything that only they used |
| Reorder Pages | `/organize-pdf/` | Moves one or many pages with the mouse, a finger or the keyboard, and sorts double-sided scans |
| Rotate PDF | `/rotate-pdf/` | Turns pages, and finds the ones that lie on their side by reading them |
| Booklet | `/booklet-pdf/` | Arranges pages for folding, or 2 to 16 pages on one sheet |
| Crop Pages | `/crop-pdf/` | Cuts pages to a frame or to what is on them, and takes the rest out of the file |
| Add Page Numbers | `/add-page-numbers/` | Six places, five formats, inner and outer edge, any first number |
| Text Watermark | `/text-watermark/` | Words in any script, once in the middle or all over the page |
| Image Watermark | `/image-watermark/` | A picture in one of nine places, tiled, or dragged to its spot |
| Edit Metadata | `/edit-metadata/` | Title, author, subject, keywords, programs, dates and entries that other programs left there |
| JPG & PNG to PDF | `/jpg-to-pdf/` | One page for each picture, the way the camera was held, in its own colours, and without the place and the time that phones write into photos |
| PDF to Image | `/pdf-to-image/` | PNG, JPEG or WebP at 72, 150 or 300 DPI |
| PDF to Text | `/pdf-to-text/` | Text in the order a person reads it, column by column |

**What they share**

- A finished file goes on in the next tool without being saved in between, and the new file is shown with its real size before it is downloaded.
- Undo and redo, also for sorting. The files on the desk and the settings of each tool are kept in this browser, and the privacy page has a button that clears them.
- 20 languages, light and dark, phone and desktop, and it works offline once a tool has been opened, or the tools have been saved on the home page.
- Files can be handed to and taken from other [Loadout](https://loadout.deadlymind.com) apps, on the device.

**What they do not do**

- No text recognition (OCR) and no compression.
- No passwords are removed. A PDF that is protected against changes can only be turned into images and text, and one that needs a password to be opened asks for it. The password is never stored.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/pdfkit-tools/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

## Privacy

Documents never leave the device. They are read with the File API, changed in a worker and saved as a download. The files on the desk, the settings, the language and the theme are kept in this browser until they are cleared. The one cookie there is remembers the design if you change it. There are no analytics, no advertising and no tracking cookies.

## How it is built

Next.js 16 as a static export, React 19, TypeScript and plain CSS. [pdf-lib](https://pdf-lib.js.org/) writes PDFs, [PDF.js](https://mozilla.github.io/pdf.js/) paints and reads them. There is no component library.

- **Jobs in a worker.** Every tool describes what it wants as a job (`src/engine/jobs.ts`), and one worker does it. The page stays free, and the same functions run in the tests. A new job stops the one before it.
- **Pages keep what belongs to them.** `copy.ts` copies pages with their form fields, links, comments, bookmarks and layers, and points links at the new places. What only the left-out pages used is not in the new file, also when all pages share one list of pictures and typefaces (`lists.ts`).
- **Shown is what is written.** `place.ts` works out where a number or a stamp goes, for the preview and for the file. Text is measured letter by letter as PDF viewers draw it (`widths.ts`), and words that the built-in typefaces cannot write are painted by the browser and placed as a picture.
- **Cropping removes.** `crop.ts` takes a page apart, throws away what lies outside the frame and cuts text, shapes and pictures at its edge. Photos (`jpeg.ts`) and faxes (`fax.ts`) are cut in their own format, so they keep their quality and stay small. A page that cannot be cut that way is painted, and the tool says which one. "Only hide it" sets the frame without removing anything.
- **Reading order.** `reading.ts` looks at the white between the pieces of text: gutters make columns, short cells in line make a table, and what runs across divides the page.
- **Booklets.** `impose.ts` lists which page goes where on each side of each sheet. The home page, the preview and the file all use that list.
- **The sample.** "How to refold a map" is drawn from one list of shapes and words, on the page as SVG and in the file with pdf-lib, so the desk has something on it before any library is loaded.

```
src/
  app/         Pages: home, one per tool, FAQ, privacy
  home/        The desk, what each tool shows on it, and the sections below
  bench/       The bench all tools share: rail, pages, drawer, slip
    tools/     One file for each tool
  desk/        Files on the desk, thumbnails, dragging, PDF.js
  engine/      What reads and writes PDFs, without any page around it
  sample/      The sample documents
  tools/       Names, texts and drawings of the tools
  site/        Header, footer, styles, saved work
  kit/         Parts shared by all Loadout apps
e2e/           Browser tests, and made-up PDFs with everything that is difficult
```

A new tool needs an entry in `src/tools/list.ts`, a drawing in `src/tools/Pictogram.tsx`, a file in `src/bench/tools/` and a line in `src/bench/Tool.tsx`. Its page, its place in the lists and in the sitemap follow from that.

## Development

Node.js 22.13 or newer.

```bash
npm ci             # also copies the worker and data of PDF.js into public/
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm test           # unit tests: files are written and opened again
npm run build      # static site in out/
npm run e2e        # browser tests against out/
```

Set `NEXT_PUBLIC_SITE_URL` when you build for another address. `out/` can be served by any static host from the root of a domain. The host has to send `.mjs` files as JavaScript, because the worker of PDF.js is one.

`scripts/fix-export.mjs` runs after every build. On Windows, Next.js writes the files for link previews into nested folders, and the script puts them where the browser asks for them.

## Limits

- The browser's memory is the limit. Up to 25 MB the new file is worked out while you change things, above that when you press the button.
- The desk keeps the last twelve files, up to 300 MB together. Files that were opened together stay together, and a list, such as the one of Merge, keeps all of its files.
- A digital signature becomes invalid when a file changes, and structure notes for screen readers are not carried over when pages are copied. Attached files go along when all pages do: Extract, Delete, Split and Booklet leave them out. The slip says so when a file has them.
- Page labels such as i, ii, iii are not carried over when pages are copied. The new file counts from 1.
- Pages far beyond poster size are painted smaller when they become images, and the tool names them.
