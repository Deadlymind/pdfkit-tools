import { appManifest } from "@/kit/manifest";
import { site } from "@/site/info";

export const dynamic = "force-static";
export default function manifest() {
  return appManifest("pdfkit", {
    description: site.description,
    themeColor: "#dfe5f0",
    backgroundColor: "#dfe5f0",
    shortcuts: [
      { name: "Merge PDF", url: "/merge-pdf/" },
      { name: "Reorder Pages", url: "/organize-pdf/" },
      { name: "Rotate PDF", url: "/rotate-pdf/" },
    ],
  });
}
