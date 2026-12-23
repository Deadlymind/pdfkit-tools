// What the site is called and what is said about it as a whole.
export const site = {
  /** Its full name, for search engines and other apps. */
  name: "PDFKit Tools",
  /** Its name on the page. */
  short: "PDFKit",
  description: "Merge, split, rotate, reorder, convert, number and watermark PDF files for free. Every tool runs locally in your browser — your documents are never uploaded.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/pdfkit-tools",
} as const;

export const questions = [
  {
    q: "Is PDFKit Tools really free?",
    a: "Yes. Every tool is free to use with no account, no watermark on your output, and no usage limits beyond what your device can handle.",
  },
  {
    q: "Are my files uploaded to a server?",
    a: "No. There is no server that could take them. The page itself opens, changes and saves your files, on your own device.",
  },
  {
    q: "How can I check that nothing is uploaded?",
    a: "Open your browser's developer tools, switch to the Network tab and process a file. You'll see the app's own scripts load, but no request carries your document. Once the page has loaded you can even disconnect from the internet and the tools keep working.",
  },
  {
    q: "What happens to my files when I close the tab?",
    a: "They stay in this browser, so that you can go on where you stopped: the PDF on the desk, the last few files and your settings. The privacy page shows what is kept, and “Clear saved work” there removes all of it.",
  },
  {
    q: "Is there a file size limit?",
    a: "There is no fixed limit. Because processing happens on your device, the practical limit depends on your browser and available memory. Files of a few hundred megabytes usually work on desktop computers; phones and tablets have less memory.",
  },
  {
    q: "Can I open password-protected PDFs?",
    a: "You can turn them into images and text when you know the password that opens them. A protected file cannot be changed here, and PDFKit Tools does not remove passwords.",
  },
  {
    q: "Are bookmarks, links and form fields preserved?",
    a: "Yes, as far as they belong to pages you keep. Links and bookmarks to pages you leave out are removed together with them. A digital signature vouches for the file as it was, so it becomes invalid when the file changes; you are told when that happens.",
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
