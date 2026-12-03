"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { LabsMark } from "@/components/labs/labs-mark";

const NAV = [
  { href: "/labs/research", label: "Research" },
  { href: "/labs/posture", label: "Posture" },
  { href: "/labs/careers", label: "Careers" },
] as const;

export function LabsHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const linkClass = (href: string) =>
    `text-[13px] transition-colors hover:text-fg ${
      pathname.startsWith(href) ? "text-fg" : "text-fg-muted"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-canvas/85 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/labs" className="flex items-center gap-2.5 text-fg" aria-label="Sorvex Labs home">
          <LabsMark />
          <span className="text-[15px] font-[640] tracking-tight">
            Sorvex <span className="font-normal text-fg-muted">Labs</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Sorvex Labs">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={linkClass(item.href)}
              aria-current={pathname.startsWith(item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/"
            className="font-mono text-[12px] tracking-[0.08em] text-accent transition-colors hover:text-fg"
          >
            Keelway →
          </Link>
        </nav>
        <button
          type="button"
          className="-mr-3 flex h-[44px] w-[44px] items-center justify-center text-fg md:hidden"
          aria-expanded={open}
          aria-label="Toggle navigation"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={20} strokeWidth={1.5} aria-hidden="true" /> : <Menu size={20} strokeWidth={1.5} aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <nav className="border-t border-border px-5 py-4 md:hidden" aria-label="Sorvex Labs mobile">
          <div className="flex flex-col gap-4 text-sm">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="-my-1 flex min-h-[44px] items-center text-fg"
                aria-current={pathname.startsWith(item.href) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <Link href="/" className="-my-1 flex min-h-[44px] items-center font-mono text-[12px] tracking-[0.08em] text-accent" onClick={() => setOpen(false)}>
              Keelway →
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
