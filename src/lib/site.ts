export const SITE = {
  name: "PDFKit Tools",
  shortName: "PDFKit",
  tagline: "Free, private PDF tools that run in your browser",
  description:
    "Merge, split, rotate, reorder, convert, number and watermark PDF files for free. Every tool runs locally in your browser — your documents are never uploaded.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
} as const;

export const GENERAL_FAQS = [
  {
    q: "Is PDFKit Tools really free?",
    a: "Yes. Every tool is free to use with no account, no watermark on your output, and no usage limits beyond what your device can handle.",
  },
  {
    q: "Are my files uploaded to a server?",
    a: "No. PDFKit Tools is a static web app. Your files are opened with JavaScript inside your browser tab and processed on your own device. There is no upload endpoint, no database and no file storage.",
  },
  {
    q: "How can I check that nothing is uploaded?",
    a: "Open your browser's developer tools, switch to the Network tab and process a file. You'll see the app's own scripts load, but no request carries your document. Once the page has loaded you can even disconnect from the internet and the tools keep working.",
  },
  {
    q: "What happens to my files when I close the tab?",
    a: "They're gone. Files only live in your browser's memory while the page is open. We release temporary memory and download links as soon as they're no longer needed.",
  },
  {
    q: "Is there a file size limit?",
    a: "There is no fixed limit. Because processing happens on your device, the practical limit depends on your browser and available memory. Files of a few hundred megabytes usually work on desktop computers; phones and tablets have less memory.",
  },
  {
    q: "Can I open password-protected PDFs?",
    a: "No. Encrypted or password-protected PDFs aren't supported, and PDFKit Tools does not remove passwords or encryption. Remove the protection with the software that created the file, then try again.",
  },
  {
    q: "Are bookmarks, links and form fields preserved?",
    a: "Tools that edit pages in place (rotate, page numbers, watermarks, metadata) keep the rest of the document intact. Tools that build a new document from selected pages (merge, split, extract, delete, reorder) copy each page's content and annotations, but document-level bookmarks and interactive form fields may not carry over.",
  },
  {
    q: "Does PDFKit Tools do OCR or compression?",
    a: "No. PDFKit Tools doesn't recognise text in scanned documents (OCR) and doesn't offer PDF compression. We only list features that are actually implemented.",
  },
  {
    q: "Which browsers are supported?",
    a: "Recent versions of Chrome, Edge, Firefox and Safari on desktop and mobile. JavaScript must be enabled.",
  },
] as const;
