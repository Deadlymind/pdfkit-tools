# PDFKit Tools

**Live site: [pdfkit.deadlymind.com](https://pdfkit.deadlymind.com)**

Free, private PDF utilities that run entirely in the browser. Documents are never uploaded: every operation happens on the user's device with [pdf-lib](https://pdf-lib.js.org/) and [PDF.js](https://mozilla.github.io/pdf.js/).

There is no backend, database, authentication or paid API. The site can be deployed as a Next.js app or exported as plain static files.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/pdfkit-tools/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Tools

| Tool | Route | What it does |
| --- | --- | --- |
| Merge PDF | `/merge-pdf` | Combines several PDFs in drag-and-drop order |
| Split PDF | `/split-pdf` | Splits by custom ranges (`1-3, 4, 8-`), every N pages, or every page |
| Extract Pages | `/extract-pages` | Saves selected pages as one PDF or as one PDF per page |
| Delete Pages | `/delete-pages` | Removes selected pages |
| Reorder Pages | `/organize-pdf` | Reorders pages by drag and drop, keyboard or arrow buttons, and can reverse the order |
| Rotate PDF | `/rotate-pdf` | Rotates single pages, a selection, or every page |
| JPG & PNG to PDF | `/jpg-to-pdf` | Converts images to PDF with page size, orientation and margin options; respects JPEG EXIF orientation |
| PDF to Image | `/pdf-to-image` | Renders pages to PNG or JPEG at 72, 150 or 300 DPI |
| Add Page Numbers | `/add-page-numbers` | Adds page numbers with six positions, five formats, a start number and a page range |
| Text Watermark | `/text-watermark` | Adds centered or tiled text with font, color, opacity and angle options |
| Image Watermark | `/image-watermark` | Places a PNG or JPG logo using a 9-position grid or tiling, with size, opacity and rotation |
| Edit Metadata | `/edit-metadata` | Views, edits or clears the title, author, subject, keywords, creator, producer and dates |

Every workspace includes:

- Drag-and-drop or click-to-browse upload, with multiple files where it makes sense
- Lazily rendered page thumbnails
- Visual page selection, including Shift+click ranges and typed ranges
- File name, size and page count
- A progress indicator
- Single-file download or a ZIP of all outputs
- Adjust and Start over buttons
- Clear messages for invalid, damaged or password-protected files

Number and watermark placement follows how a page is displayed, so results stay upright on pages that have a `/Rotate` value.

### What it does not do

The following features are not implemented, and the site does not claim them:

- OCR
- PDF compression
- Removing passwords or encryption

Encrypted PDFs are rejected with an explanation. PDF to Image is the exception: it can render PDFs that open without a password.

Tools that build a new document from pages (merge, split, extract, delete, reorder) bring along the comments, links, bookmarks, form fields and layers of these pages. Nothing of a page that is left out stays in the file. Photos go into a document without the notes of the camera (place, time, name of the phone).

## Tech stack

- **Next.js 16** (App Router, Turbopack), **React 19**, **TypeScript**
- **Tailwind CSS v4**, **shadcn/ui** (Radix), **lucide-react** icons, **next-themes** for light and dark modes
- **pdf-lib** to create and modify PDFs
- **pdfjs-dist** (legacy build, for wider browser support) for thumbnails, previews and image export
- **JSZip** for ZIP downloads
- **@dnd-kit** for accessible drag and drop

## Getting started

Requirements: Node.js ≥ 22.13 (the version pdfjs-dist requires) and npm.

```bash
npm install        # also copies PDF.js assets into public/pdfjs (postinstall)
npm run dev        # http://localhost:3000
```

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (`.next/`) |
| `npm start` | Serve the production build |
| `npm run build:static` | Fully static export to `out/` |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` | Lint, typecheck and build |

### Environment variables (all optional)

| Variable | Default | Used for |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Canonical URLs, Open Graph, `sitemap.xml`, `robots.txt`, JSON-LD. **Set this in production.** |
| `NEXT_PUBLIC_BASE_PATH` | *(empty)* | Hosting under a sub-path, e.g. `/pdfkit` for GitHub Pages project sites |
| `STATIC_EXPORT` | *(unset)* | `1` switches `next build` to static export (`npm run build:static` sets it for you) |

## How it works

### Browser-only processing

- Each tool page is a statically rendered server component with SEO content: title, intro, how-to steps, FAQ, related tools and JSON-LD. The interactive workspace is loaded with `next/dynamic` and `ssr: false` (`src/components/tools/tool-app.tsx`), so pdf-lib, PDF.js and canvas code only run in the browser, and each tool is its own chunk.
- Uploaded files are checked by extension or MIME type and by their leading bytes (`%PDF-`, JPEG and PNG signatures) before parsing.
- Tools that write PDFs (everything except PDF to Image) also parse the file with pdf-lib on upload, so encrypted or unreadable PDFs are rejected straight away rather than at download time.

### PDF.js worker setup

`scripts/copy-pdfjs-assets.mjs` runs on `postinstall`, `predev` and `prebuild`. It copies the following from the installed `pdfjs-dist` into `public/pdfjs/`:

- The legacy worker (`pdf.worker.min.mjs`)
- `cmaps/`, `standard_fonts/`, `wasm/` (JPEG 2000 and JBIG2 decoders) and `iccs/`

`src/lib/pdf/pdfjs.ts` imports PDF.js lazily on the client and points `GlobalWorkerOptions.workerSrc` and the data URLs at those files. Because the worker is copied from the same installed package, its version always matches the library. `public/pdfjs` is generated and git-ignored.

### Memory management

- PDF.js documents are destroyed when a file is replaced, reset or unmounted (`closePdfjsDocument`).
- Thumbnails render lazily with an IntersectionObserver, at most three at a time. Render tasks are cancelled on unmount, and canvases are released by zeroing their size.
- Object URLs for image previews, merge thumbnails and watermark images are revoked when items are removed or the tool unmounts. Download URLs are revoked shortly after the download starts.
- Image export guards against browser canvas size limits by scaling oversized pages down. It also renders with PDF.js's `print` intent, which is not paced by `requestAnimationFrame`, so long exports keep running in background tabs.
- Long jobs yield with a `MessageChannel` rather than `setTimeout`, because timers are throttled in background tabs.

## Project structure

```
scripts/                    PDF.js asset copy + static export helpers
src/app/                    Routes: home, [tool], faq, privacy, sitemap, robots, icon
src/components/tools/       One client component per tool + dynamic loader
src/components/workspace/   Shared workspace UI (dropzone, page grid, thumbnails,
                            selection toolbar, previews, progress/results)
src/components/ui/          shadcn/ui components
src/hooks/                  usePdfFile, useTask, usePageSelection
src/lib/pdf/                pdf-lib operations, PDF.js helpers, page ranges,
                            rotation-aware placement, EXIF orientation
src/lib/pdf/engine/         Copies pages with everything that belongs to them and
                            nothing else. The same files as src/engine/ on new-design
src/lib/tools.ts            Tool registry: names, SEO copy, steps, FAQs
```

To add a tool:

1. Add an entry to `src/lib/tools.ts`.
2. Create its component in `src/components/tools/`.
3. Register the component in `tool-app.tsx`.

The route, sitemap entry and navigation links are generated from the registry.

## Deployment

### Vercel (simplest)

1. Push the repository to GitHub, GitLab or Bitbucket and import it in Vercel. The framework is detected automatically.
2. Add `NEXT_PUBLIC_SITE_URL=https://your-domain.com` under **Settings → Environment Variables**.
3. Deploy. Vercel runs `npm install` (the postinstall copies the PDF.js assets) and `npm run build`.

The security headers in `next.config.ts` (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy`) are applied automatically.

### Any Node.js host

```bash
npm ci
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
npm start            # PORT=8080 npm start to change the port
```

### Static hosting (Netlify, Cloudflare Pages, GitHub Pages, S3, nginx…)

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build:static
# upload the contents of ./out
```

`scripts/fix-export.mjs` runs after every `npm run build` (npm `postbuild`), which includes `npm run build:static`. Next.js 16 writes the per-segment link-prefetch files into nested folders when the build runs on Windows, which makes in-site link clicks request files that are not there. The script renames them to the file names the browser asks for. It does nothing on macOS and Linux, where the export is already correct, and nothing after a server build.

- **Netlify / Cloudflare Pages:** build command `npm run build:static`, publish directory `out`. Set `NEXT_PUBLIC_SITE_URL` in the dashboard.
- **GitHub Pages (project site):** build with `NEXT_PUBLIC_BASE_PATH=/<repo-name>` and `NEXT_PUBLIC_SITE_URL=https://<user>.github.io/<repo-name>`, then publish `out/`. Add an empty `out/.nojekyll` so the `_next/` folder is served.
- **nginx / S3:** serve `out/` as the document root. Routes are exported as `merge-pdf.html` and similar files, so enable extensionless URLs. For nginx, use `try_files $uri $uri.html $uri/ =404;`.

Static hosts must serve `.mjs` files as JavaScript, because the PDF.js worker is `pdfjs/pdf.worker.min.mjs`. Netlify, Vercel, Cloudflare and GitHub Pages already do this. For nginx, add:

```nginx
types { application/javascript mjs; }
```

Custom headers aren't part of a static export. Add them in your host's config if you want them, for example in Netlify's `_headers` file:

```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
```

## Privacy

There is no upload endpoint, analytics or tracking code. The only value saved in the browser is the theme preference. The `/privacy` page explains this to users, including how to check it with the browser's Network tab.

## Browser support

Recent Chrome, Edge, Firefox and Safari on desktop and mobile. Very large documents are limited by the memory available to the browser tab.
