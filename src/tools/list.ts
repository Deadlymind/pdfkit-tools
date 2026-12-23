// What each tool is called and what is said about it. The page of a tool, the home page, the search and the
// structured data all read from here.
export type ToolCategory = "organize" | "convert" | "edit";

export type ToolSlug =
  | "merge-pdf"
  | "split-pdf"
  | "extract-pages"
  | "delete-pages"
  | "organize-pdf"
  | "rotate-pdf"
  | "jpg-to-pdf"
  | "pdf-to-image"
  | "add-page-numbers"
  | "text-watermark"
  | "image-watermark"
  | "edit-metadata"
  | "booklet-pdf"
  | "crop-pdf"
  | "pdf-to-text";

export type ToolFaq = {
  q: string;
  a: string;
};

export type Tool = {
  slug: ToolSlug;
  name: string;
  /** One line: what it does. */
  tagline: string;
  /** The heading of its page. */
  headline: string;
  /** A paragraph for search engines and for the section below the desk. */
  intro: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  category: ToolCategory;
  steps: [string, string, string];
  faqs: ToolFaq[];
};

export const categories: { id: ToolCategory; label: string }[] = [
  { id: "organize", label: "Organize pages" },
  { id: "edit", label: "Edit & annotate" },
  { id: "convert", label: "Convert" },
];

const privacyFaq: ToolFaq = {
  q: "Are my files uploaded anywhere?",
  a: "No. Your files are read and processed by JavaScript running in your own browser tab. Nothing is sent to a server, and the result is generated on your device.",
};

export const tools: Tool[] = [
  {
    slug: "merge-pdf",
    name: "Merge PDF",
    tagline: "Combine several PDFs into one document, in the order you choose.",
    headline: "Merge PDF files",
    intro:
      "Combine multiple PDF documents into a single file. Drag files to set their order, choose the pages you need from each, and save everything as one document.",
    seoTitle: "Merge PDF Files Online for Free — Private, No Upload",
    seoDescription:
      "Combine multiple PDF files into one document directly in your browser. Free, private and fast — your files never leave your device.",
    keywords: ["merge pdf", "combine pdf", "join pdf files", "pdf merger"],
    category: "organize",
    steps: [
      "Add two or more PDF files.",
      "Drag the files into the order you want.",
      "Choose Download PDF. Every file becomes a bookmark in the new one.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Is there a limit to how many files I can merge?",
        a: "There is no fixed limit. The practical limit is your device's memory — dozens of typical documents merge comfortably on a modern computer.",
      },
      {
        q: "Are bookmarks and form fields kept?",
        a: "Yes. Bookmarks, links, comments and form fields come along. When two files have a field with the same name, the second one gets a number, so that both keep what was filled in.",
      },
    ],
  },
  {
    slug: "split-pdf",
    name: "Split PDF",
    tagline: "Split a PDF by page ranges, into fixed-size chunks or single pages.",
    headline: "Split a PDF",
    intro:
      "Break a PDF into several smaller documents using custom page ranges, every N pages, or one file per page. Multiple results are bundled into a ZIP.",
    seoTitle: "Split PDF by Page Range — Free Online PDF Splitter",
    seoDescription:
      "Split a PDF into multiple files by custom page ranges, fixed chunks or single pages. Runs entirely in your browser — no uploads.",
    keywords: ["split pdf", "pdf splitter", "split pdf by page range", "separate pdf pages"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Click between two pages to cut there, or type page ranges such as 1-3, 4-8.",
      "Download one part, or all parts as a ZIP.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "How do I write page ranges?",
        a: "Separate ranges with commas. Use a hyphen for a span: “1-3, 5, 8-10” creates three files. An open range like “8-” runs to the last page.",
      },
      {
        q: "Can I get every page as its own PDF?",
        a: "Yes — choose “Every page” and each page becomes a separate PDF, delivered as a ZIP archive.",
      },
    ],
  },
  {
    slug: "extract-pages",
    name: "Extract Pages",
    tagline: "Pick pages visually and save them as a new PDF.",
    headline: "Extract pages from a PDF",
    intro:
      "Select the pages you need from page thumbnails or type a page range, then save just those pages as a new PDF document.",
    seoTitle: "Extract Pages from PDF — Free, Private, In-Browser",
    seoDescription:
      "Select pages from a PDF with visual thumbnails and save them into a new PDF. Free and private: processed on your device.",
    keywords: ["extract pdf pages", "save pdf pages", "pdf page extractor"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Click page thumbnails or type a range to select pages.",
      "Choose Download PDF to save only these pages.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Can I select a range quickly?",
        a: "Yes. Click one page, then Shift+click another to select everything in between, or type a range like “2-6, 9” into the selection box.",
      },
      {
        q: "Is the original file changed?",
        a: "No. Your original file is never modified; a new PDF containing only the selected pages is created.",
      },
    ],
  },
  {
    slug: "delete-pages",
    name: "Delete Pages",
    tagline: "Remove unwanted pages from a PDF in a few clicks.",
    headline: "Delete pages from a PDF",
    intro:
      "Mark the pages you want to remove and download a clean copy of your document without them.",
    seoTitle: "Delete PDF Pages Online — Remove Pages Free & Privately",
    seoDescription:
      "Remove pages from a PDF using visual thumbnails. Free, fast and private — your PDF is processed locally in your browser.",
    keywords: ["delete pdf pages", "remove pages from pdf", "pdf page remover"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Click the pages you want to remove.",
      "Choose Download PDF to save the rest.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Can I delete every page?",
        a: "No — a PDF must contain at least one page, so at least one page has to remain.",
      },
      {
        q: "Is a deleted page really gone?",
        a: "Yes. The new file is written without it: its text, pictures, form fields and comments are not in there any more, and links that led to it are removed.",
      },
    ],
  },
  {
    slug: "organize-pdf",
    name: "Reorder Pages",
    tagline: "Drag and drop page thumbnails to rearrange a PDF.",
    headline: "Reorder PDF pages",
    intro:
      "Rearrange the pages of a PDF by dragging thumbnails into a new order. You can also reverse the order or move pages with the keyboard.",
    seoTitle: "Reorder PDF Pages with Drag and Drop — Free Organizer",
    seoDescription:
      "Rearrange PDF pages by dragging thumbnails. Reverse page order and save a reorganized PDF — all in your browser, nothing uploaded.",
    keywords: ["reorder pdf pages", "rearrange pdf", "organize pdf", "sort pdf pages"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Drag page thumbnails into the order you want.",
      "Choose Download PDF to save the new order.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Can I reorder pages with the keyboard?",
        a: "Yes. Focus a page, press Space to pick it up, use the arrow keys to move it and press Space again to drop it. Escape puts it back.",
      },
      {
        q: "I scanned the fronts and then the backs. Can that be sorted?",
        a: "Yes. “Interleave” takes the second half of the pages, turns its order round if you wish, and puts each back behind its front.",
      },
    ],
  },
  {
    slug: "rotate-pdf",
    name: "Rotate PDF",
    tagline: "Rotate individual pages or the whole document.",
    headline: "Rotate PDF pages",
    intro:
      "Rotate single pages, a selection, or every page of a PDF by 90°, 180° or 270°, with a live preview before you save.",
    seoTitle: "Rotate PDF Pages Online — Free & Private PDF Rotator",
    seoDescription:
      "Rotate one page or all pages of a PDF and save the result permanently. Runs locally in your browser with live previews.",
    keywords: ["rotate pdf", "rotate pdf pages", "turn pdf page", "fix pdf orientation"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Rotate pages individually or select several and rotate them together.",
      "Choose Download PDF to save them that way.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Is the rotation permanent?",
        a: "Yes. The page rotation is written into the new PDF, so it opens correctly in any PDF viewer.",
      },
    ],
  },
  {
    slug: "jpg-to-pdf",
    name: "JPG & PNG to PDF",
    tagline: "Turn JPG and PNG images into a PDF document.",
    headline: "Convert JPG and PNG images to PDF",
    intro:
      "Combine photos, scans and screenshots into a single PDF. Choose the page size, orientation and margins, and reorder images before converting.",
    seoTitle: "JPG to PDF & PNG to PDF Converter — Free, No Upload",
    seoDescription:
      "Convert JPG and PNG images into a PDF in your browser. Set page size, orientation and margins. Free, private and fast.",
    keywords: ["jpg to pdf", "png to pdf", "image to pdf", "convert photos to pdf"],
    category: "convert",
    steps: [
      "Add one or more JPG or PNG images.",
      "Drag to reorder and choose page size, orientation and margins.",
      "Choose Download PDF. Each picture gets a page of its own.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Will my images lose quality?",
        a: "No. JPG and PNG images are embedded as-is without re-compression, so the PDF keeps their original quality.",
      },
      {
        q: "Are phone photos rotated correctly?",
        a: "Yes. The EXIF orientation of JPG photos is respected, so portrait photos stay upright.",
      },
      {
        q: "Does the PDF tell where a photo was taken?",
        a: "No. Phones write the place, the time and their own name into a photo. Only the picture goes into the PDF, without these notes, and without the film that some phones hang on to it.",
      },
    ],
  },
  {
    slug: "pdf-to-image",
    name: "PDF to Image",
    tagline: "Export PDF pages as high-quality PNG or JPEG images.",
    headline: "Convert PDF pages to PNG or JPEG",
    intro:
      "Render each page of a PDF as an image. Pick PNG or JPEG, choose a resolution, and download single images or a ZIP of all pages.",
    seoTitle: "PDF to JPG / PNG Converter — Free, Private, High Quality",
    seoDescription:
      "Convert PDF pages to PNG or JPEG images at up to 300 DPI. Rendered in your browser — no upload, no watermark.",
    keywords: ["pdf to jpg", "pdf to png", "pdf to image", "convert pdf to images"],
    category: "convert",
    steps: [
      "Choose a PDF file.",
      "Select pages, the image format and the resolution.",
      "Download the images, as a ZIP when there are several.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Which resolution should I choose?",
        a: "150 DPI is good for screens and sharing. Choose 300 DPI for printing or when you need to zoom into fine detail — files will be larger.",
      },
      {
        q: "PNG or JPEG?",
        a: "PNG is lossless and best for text and diagrams. JPEG produces much smaller files and suits photos and scans.",
      },
    ],
  },
  {
    slug: "add-page-numbers",
    name: "Add Page Numbers",
    tagline: "Number pages with your choice of position, format and style.",
    headline: "Add page numbers to a PDF",
    intro:
      "Insert page numbers into a PDF. Choose the position, number format, starting number, font size and which pages to number.",
    seoTitle: "Add Page Numbers to PDF — Free Online, No Upload",
    seoDescription:
      "Insert page numbers into any PDF with custom position, format and starting number. Processed privately in your browser.",
    keywords: ["add page numbers to pdf", "number pdf pages", "pdf pagination"],
    category: "edit",
    steps: [
      "Choose a PDF file.",
      "Pick position, format, font size and the pages to number.",
      "Choose Download PDF to save the numbered pages.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Can I skip the cover page?",
        a: "Yes. Choose which pages to number with a page range, and set the starting number independently.",
      },
      {
        q: "Do rotated pages get numbered correctly?",
        a: "Yes. Numbers are placed relative to how the page is displayed, so they appear upright even on rotated pages.",
      },
    ],
  },
  {
    slug: "text-watermark",
    name: "Text Watermark",
    tagline: "Stamp text like CONFIDENTIAL or DRAFT across your pages.",
    headline: "Add a text watermark to a PDF",
    intro:
      "Stamp a text watermark onto your PDF pages. Control the font, size, color, opacity, angle and placement — centered or tiled across the page.",
    seoTitle: "Add Text Watermark to PDF — Free & Private",
    seoDescription:
      "Watermark PDF pages with custom text, color, opacity and rotation. Centered or tiled. Runs entirely in your browser.",
    keywords: ["watermark pdf", "add text watermark", "confidential stamp pdf", "draft watermark"],
    category: "edit",
    steps: [
      "Choose a PDF file.",
      "Type your watermark text and adjust its style.",
      "Choose Download PDF to save the stamped pages.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Which characters are supported?",
        a: "If a standard PDF font cannot display your text, the browser inserts the watermark as an image using available fonts. Check the preview before saving.",
      },
      {
        q: "Can the watermark be removed later?",
        a: "The watermark is drawn into the page content. It is not encryption or DRM, so a determined user with PDF editing software could remove it.",
      },
    ],
  },
  {
    slug: "image-watermark",
    name: "Image Watermark",
    tagline: "Place a logo or stamp image on every page.",
    headline: "Add an image watermark to a PDF",
    intro:
      "Place a PNG or JPG image — such as a logo, signature stamp or seal — onto your PDF pages with adjustable size, position, rotation and opacity.",
    seoTitle: "Add Image or Logo Watermark to PDF — Free, No Upload",
    seoDescription:
      "Stamp a logo or image onto PDF pages with custom size, position, opacity and rotation. Private, in-browser processing.",
    keywords: ["image watermark pdf", "add logo to pdf", "stamp image on pdf"],
    category: "edit",
    steps: [
      "Choose a PDF file and a PNG or JPG image.",
      "Drag the image to its place, and adjust size, rotation and opacity.",
      "Choose Download PDF to save the stamped pages.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Is transparency supported?",
        a: "Yes. Transparent areas of PNG images stay transparent, and you can make the whole image more transparent with the opacity slider.",
      },
    ],
  },
  {
    slug: "edit-metadata",
    name: "Edit Metadata",
    tagline: "View and change the title, author, subject and keywords.",
    headline: "Edit PDF metadata",
    intro:
      "View and edit a PDF's document properties — title, author, subject, keywords, creator and producer — or clear them before sharing.",
    seoTitle: "Edit PDF Metadata — Change Title, Author & Keywords Free",
    seoDescription:
      "View, edit or remove PDF document properties such as title, author, subject and keywords. Private, in-browser PDF metadata editor.",
    keywords: ["edit pdf metadata", "change pdf title", "pdf properties editor", "remove pdf author"],
    category: "edit",
    steps: [
      "Choose a PDF file.",
      "Edit the document properties or clear them.",
      "Choose Download PDF to save the new details.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Which metadata is changed?",
        a: "The document information dictionary (title, author, subject, keywords, creator, producer and dates) is updated. The separate XMP metadata stream, if present, is removed so that PDF readers show your edited values.",
      },
      {
        q: "Does this remove hidden data inside the pages?",
        a: "No. This tool edits document properties only. It does not scrub text, images, comments or other content inside the pages.",
      },
    ],
  },
  {
    slug: "booklet-pdf",
    name: "Booklet",
    tagline: "Print a PDF as a folded booklet, or several pages on one sheet.",
    headline: "Make a booklet from a PDF",
    intro:
      "Put the pages in the order that turns a folded stack of paper into a booklet, or place 2, 4, 6, 8, 9 or 16 pages on each sheet to save paper.",
    seoTitle: "PDF Booklet Maker — Booklets and Several Pages per Sheet",
    seoDescription:
      "Arrange a PDF for printing as a folded booklet or with several pages per sheet. See every sheet, front and back, before you print. Free, in your browser.",
    keywords: ["pdf booklet", "booklet printing", "pages per sheet pdf", "2-up pdf", "imposition pdf"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Choose Booklet or Pages per sheet, and the paper of your printer.",
      "Print on both sides, fold the stack in the middle, and staple it.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "How do I print the booklet?",
        a: "Print the new PDF on both sides at its actual size. Choose “flip on short edge” in the print dialog, or change “Printer flips on” here if yours can only flip on the long edge.",
      },
      {
        q: "What if the number of pages cannot be divided by four?",
        a: "Every folded sheet carries four pages. The places that are left over at the end stay empty.",
      },
      {
        q: "Do thick booklets work?",
        a: "Yes. Choose how many sheets are folded together, and the pages are arranged in small folds that lie behind each other, as in a bound book.",
      },
    ],
  },
  {
    slug: "crop-pdf",
    name: "Crop Pages",
    tagline: "Cut pages to a frame, or let the white margins be found.",
    headline: "Crop PDF pages",
    intro:
      "Draw a frame on the pages or have the white margins found. What lies outside is taken out of the file, not only out of sight.",
    seoTitle: "Crop PDF Pages Online — Remove White Margins, Free",
    seoDescription:
      "Crop PDF pages by dragging a frame or by finding the white margins automatically. What you cut off is really removed from the file. Free and private.",
    keywords: ["crop pdf", "remove pdf margins", "trim pdf pages", "cut pdf margins"],
    category: "organize",
    steps: [
      "Choose a PDF file.",
      "Drag the edges of the frame, or choose Find white margins.",
      "Choose Download PDF to save the cropped pages.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Is the part I cut off really gone?",
        a: "Yes. Many programs only hide it, and anybody can bring it back. Here the letters, pictures and comments outside the frame are removed from the file. A line or shape that crosses the frame is kept whole and hidden outside of it.",
      },
      {
        q: "Can I only hide the margins?",
        a: "Yes. Choose “Only hide it”. The page looks the same, and the frame can be opened again in a PDF editor.",
      },
      {
        q: "Does a cropped page print larger?",
        a: "The page itself becomes smaller and its content keeps its size. Choose “fit to page” when you print to fill the paper.",
      },
    ],
  },
  {
    slug: "pdf-to-text",
    name: "PDF to Text",
    tagline: "Take the text out of a PDF, in the order a person reads it.",
    headline: "Get the text from a PDF",
    intro:
      "Reads columns one after the other, puts divided words back together and joins the lines of a paragraph. Copy the text or save it as a .txt file.",
    seoTitle: "PDF to Text — Extract Text in Reading Order, Free",
    seoDescription:
      "Extract the text of a PDF in reading order: columns, tables, paragraphs and divided words are put right. Save it as a .txt file. Free, in your browser.",
    keywords: ["pdf to text", "extract text from pdf", "pdf to txt", "copy text from pdf"],
    category: "convert",
    steps: [
      "Choose a PDF file.",
      "Check the order that is drawn on the page, and choose what to leave out.",
      "Copy the text, or download it as a .txt file.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Does it read scanned pages?",
        a: "Only if the scan already contains a text layer. Pages without any text are named, so you know what is missing.",
      },
      {
        q: "Why is the order drawn on the page?",
        a: "A PDF does not store what comes first. The numbers show the order that was found, so you can see at a glance whether columns and notes ended up where they belong.",
      },
    ],
  },
];

export const slugs = tools.map(({ slug }) => slug);
export const toolOf = (slug: string): Tool | undefined => tools.find((tool) => tool.slug === slug);
export const pathOf = (slug: ToolSlug): string => `/${slug}/`;
