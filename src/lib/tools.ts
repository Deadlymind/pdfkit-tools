import {
  ArrowDownUp,
  Combine,
  FileImage,
  FileOutput,
  FilePen,
  Hash,
  ImagePlus,
  type LucideIcon,
  RotateCw,
  Scissors,
  Stamp,
  Trash2,
  Type,
} from "lucide-react";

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
  | "edit-metadata";

export interface ToolFaq {
  q: string;
  a: string;
}

export interface ToolDefinition {
  slug: ToolSlug;
  name: string;
  /** One-line description shown on tool cards. */
  tagline: string;
  /** H1 on the tool page. */
  headline: string;
  /** Intro paragraph below the H1. */
  intro: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  category: ToolCategory;
  icon: LucideIcon;
  steps: [string, string, string];
  faqs: ToolFaq[];
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  organize: "Organize pages",
  convert: "Convert",
  edit: "Edit & annotate",
};

const privacyFaq: ToolFaq = {
  q: "Are my files uploaded anywhere?",
  a: "No. Your files are read and processed by JavaScript running in your own browser tab. Nothing is sent to a server, and the result is generated on your device.",
};

export const TOOLS: ToolDefinition[] = [
  {
    slug: "merge-pdf",
    name: "Merge PDF",
    tagline: "Combine several PDFs into one document, in the order you choose.",
    headline: "Merge PDF files",
    intro:
      "Combine multiple PDF documents into a single file. Drag files to set their order, then merge — everything happens locally in your browser.",
    seoTitle: "Merge PDF Files Online for Free — Private, No Upload",
    seoDescription:
      "Combine multiple PDF files into one document directly in your browser. Free, private and fast — your files never leave your device.",
    keywords: ["merge pdf", "combine pdf", "join pdf files", "pdf merger"],
    category: "organize",
    icon: Combine,
    steps: [
      "Add two or more PDF files.",
      "Drag the files into the order you want.",
      "Click Merge PDF and download the combined file.",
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
    icon: Scissors,
    steps: [
      "Choose a PDF file.",
      "Enter page ranges such as 1-3, 4-8 or pick a split mode.",
      "Download each part, or all parts as a ZIP.",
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
    icon: FileOutput,
    steps: [
      "Choose a PDF file.",
      "Click page thumbnails or type a range to select pages.",
      "Extract and download the new PDF.",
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
    icon: Trash2,
    steps: [
      "Choose a PDF file.",
      "Click the pages you want to remove.",
      "Apply and download the updated PDF.",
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
    icon: ArrowDownUp,
    steps: [
      "Choose a PDF file.",
      "Drag page thumbnails into the order you want.",
      "Save and download the reordered PDF.",
    ],
    faqs: [
      privacyFaq,
      {
        q: "Can I reorder pages with the keyboard?",
        a: "Yes. Focus a page, press Space to pick it up, use the arrow keys to move it and press Space again to drop it. Each page also has move buttons.",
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
    icon: RotateCw,
    steps: [
      "Choose a PDF file.",
      "Rotate pages individually or select several and rotate them together.",
      "Save and download the rotated PDF.",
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
    icon: ImagePlus,
    steps: [
      "Add one or more JPG or PNG images.",
      "Drag to reorder and choose page size, orientation and margins.",
      "Convert and download your PDF.",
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
    icon: FileImage,
    steps: [
      "Choose a PDF file.",
      "Select pages, the image format and the resolution.",
      "Convert and download the images or a ZIP.",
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
    icon: Hash,
    steps: [
      "Choose a PDF file.",
      "Pick position, format, font size and the pages to number.",
      "Apply and download the numbered PDF.",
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
    icon: Type,
    steps: [
      "Choose a PDF file.",
      "Type your watermark text and adjust its style.",
      "Apply and download the watermarked PDF.",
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
    icon: Stamp,
    steps: [
      "Choose a PDF file and a PNG or JPG image.",
      "Adjust size, position, rotation and opacity.",
      "Apply and download the watermarked PDF.",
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
    icon: FilePen,
    steps: [
      "Choose a PDF file.",
      "Edit the document properties or clear them.",
      "Save and download the updated PDF.",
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
];

export const TOOL_SLUGS = TOOLS.map((t) => t.slug);

export function getTool(slug: string): ToolDefinition | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function getRelatedTools(slug: ToolSlug, count = 4): ToolDefinition[] {
  const tool = getTool(slug);
  if (!tool) return [];
  const sameCategory = TOOLS.filter((t) => t.category === tool.category && t.slug !== slug);
  const others = TOOLS.filter((t) => t.category !== tool.category);
  return [...sameCategory, ...others].slice(0, count);
}
