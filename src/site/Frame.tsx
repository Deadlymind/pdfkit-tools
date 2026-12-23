"use client";
// What stands around every page.
import { LockKeyhole, Menu, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { type ReactNode, useEffect, useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { DeskKeeper } from "@/desk/Keeper";
import { Kit, LoadoutButton } from "@/kit";
import { pathOf, tools } from "@/tools/list";
import { site } from "./info";
import { useSteps } from "./steps";

const pages = [
  { href: "/#tools", title: "All tools" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
];
const kitPages = [{ href: "/", title: "Home" }, ...tools.map(({ slug, name }) => ({ href: pathOf(slug), title: name })), pages[1], pages[2]];

function PageLinks({ route }: { route: string }) {
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} prefetch={false} aria-current={route === href ? "page" : undefined}>
      {title}
    </Link>
  ));
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" className="icon-btn theme-button" aria-label="Change color theme" title="Change color theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun size={19} aria-hidden="true" />
      <Moon size={19} aria-hidden="true" />
    </button>
  );
}

function Contents({ children }: { children: ReactNode }) {
  const route = usePathname().replace(/\/?$/, "/");
  const menu = useRef<HTMLDivElement>(null);
  useSteps();
  // A link in the menu leads to another page. The menu does not come along.
  useEffect(() => {
    if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
  }, [route]);
  return (
    <>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <header className="top">
        <Link href="/" prefetch={false} className="brand" translate="no">
          <img src="/kit/icons/pdfkit.svg" alt="" width={30} height={30} />
          <span>{site.short}</span>
        </Link>
        <nav aria-label="Main">
          <PageLinks route={route} />
        </nav>
        <div className="top-tools">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <ThemeButton />
          <button type="button" className="icon-btn menu-button" popoverTarget="page-menu" aria-label="Open menu" title="Open menu">
            <Menu size={21} aria-hidden="true" />
          </button>
          <LoadoutButton />
        </div>
      </header>
      <div ref={menu} id="page-menu" popover="auto" className="menu" onClick={(event) => (event.target instanceof Element && event.target.closest("a") ? menu.current?.hidePopover() : undefined)}>
        <nav aria-label="Mobile">
          <PageLinks route={route} />
          <DesignSwitch here="new" row className="menu-row" />
        </nav>
      </div>
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer className="foot">
        <p>
          <LockKeyhole size={17} aria-hidden="true" />
          <span>Your files never leave your device.</span>
        </p>
        <Link href="/privacy/" prefetch={false}>
          Privacy
        </Link>
        <Link href="/faq/" prefetch={false}>
          FAQ
        </Link>
        <a href={site.source} target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
        <a href="https://deadlymind.com/en/loadout" target="_blank" rel="noreferrer" translate="no">
          Loadout
        </a>
      </footer>
    </>
  );
}

export function Frame({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <DeskKeeper />
      <Contents>{children}</Contents>
      <Kit app="pdfkit" pages={kitPages} />
    </ThemeProvider>
  );
}
