import type { Metadata } from "next";
import { DesignNote } from "@/design/DesignSwitch";
import { Kept } from "@/site/Kept";
import { metaFor } from "@/site/meta";
import "@/site/pages.css";

export const metadata: Metadata = metaFor({ title: "Privacy | PDFKit Tools", whole: true, description: "PDFKit Tools opens, changes and saves your PDFs inside your browser. What is kept on your device, how to clear it, and what the web server sees.", path: "/privacy/" });

const sections: { title: string; body: string[]; note?: boolean }[] = [
  {
    title: "What happens to your files",
    body: [
      "When you open or drop a file, your browser gives this page access to that file only. The page reads it, changes it and saves the result on your own device. There is no server that could receive it, and there is no account.",
      "Your original file is never changed. What you save is a new file.",
    ],
  },
  {
    title: "What stays in this browser",
    body: [
      "So that closing the tab loses nothing, this browser keeps the PDF on the desk, the last files you opened or made, the pictures you added and the settings of each tool. With more than twelve files, or more than 300 MB, the ones you have not used for the longest time go. Files that you opened together stay together, and a tool keeps the files in its list.",
      "It also keeps your language, your theme and a copy of the tools, so that they open without a connection. Only this browser on this device can read any of it.",
      "“Clear saved work” removes your files and the settings of the tools. The rest goes when you delete the site data in the settings of your browser.",
      "A password that you type to open a PDF is only used while the page is open. It is not stored.",
    ],
  },
  {
    title: "Other Loadout apps",
    body: ["“Send to…” opens another Loadout app in a new tab and passes the file from tab to tab, on your device. That only happens when you choose it."],
  },
  {
    title: "What the web server sees",
    body: [
      "The site is a set of ordinary files. As with any website, the host may keep access logs with the IP address, the page and the kind of browser. Your documents, their names and their contents are never in there, because they are never sent.",
      "There are no analytics, no advertising and no tracking cookies. Fonts and program parts come from this site.",
    ],
    note: true,
  },
  {
    title: "How to check it",
    body: ["Open the developer tools of your browser, watch the network tab and work on a file: the parts of the page itself load, but nothing carries your document away. Or switch the connection off and go on working."],
  },
  {
    title: "What it cannot do",
    body: [
      "Passwords and protection cannot be removed here. Scanned pages are pictures, and their words cannot be read. A watermark is part of the page and no lock: somebody with a PDF editor can take it out again.",
      "Very large files are limited by the memory that your browser has.",
    ],
  },
];

export default function Privacy() {
  return (
    <div className="plain wide">
      <header>
        <h1>Your files never leave your device</h1>
        <p>Every tool runs in your browser. Nobody else can see what you open here, not even the people who made this site.</p>
      </header>
      <div className="policy">
        <Kept />
        <div>
          {sections.map(({ title, body, note }) => (
            <section key={title}>
              <h2>{title}</h2>
              {body.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {note ? <DesignNote /> : null}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
