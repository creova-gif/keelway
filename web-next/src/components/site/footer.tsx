import Link from "next/link";

const GROUPS: { label: string; links: { label: string; href: string; external?: boolean }[] }[] = [
  {
    label: "Product",
    links: [
      { label: "Overview", href: "/" },
      { label: "Product", href: "/product" },
      { label: "Security", href: "/security" },
      { label: "Pricing", href: "/pricing" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    label: "Resources",
    links: [
      { label: "Docs", href: "/docs" },
      { label: "Downloads", href: "/downloads" },
      { label: "Status", href: "/status" },
      { label: "Community", href: "/community" },
      { label: "API spec", href: "/openapi.json", external: true },
      { label: "Blog", href: "/blog" },
    ],
  },
  {
    label: "Company",
    links: [
      { label: "GitHub", href: "https://github.com/creova-gif/keelway", external: true },
      { label: "Labs", href: "/labs" },
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    label: "Legal",
    links: [
      { label: "Terms & privacy", href: "/legal" },
      { label: "License", href: "https://github.com/creova-gif/keelway/blob/main/LICENSE", external: true },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer border-t border-border">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-xs">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">Keelway</p>
            <p className="mt-3 font-mono text-[11px] leading-5 text-fg-muted">
              Apache-2.0 open core &middot; BYOM from $15/seat/mo &middot; Pro from
              $29/seat/mo &middot; 0% token markup
            </p>
            <Link href="/labs" className="mt-4 inline-block font-mono text-[10px] text-accent transition-colors hover:text-fg">
              A Sorvex Labs product →
            </Link>
          </div>
          <nav className="grid grid-cols-2 gap-x-12 gap-y-6 sm:grid-cols-4" aria-label="Footer">
            {GROUPS.map((g) => (
              <div key={g.label}>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">{g.label}</p>
                <ul className="mt-3 space-y-2.5">
                  {g.links.map((l) => (
                    <li key={l.label}>
                      {l.external ? (
                        <a
                          href={l.href}
                          target="_blank"
                          rel="noopener"
                          className="text-[13px] text-fg-muted transition-colors hover:text-fg"
                        >
                          {l.label}
                        </a>
                      ) : (
                        <Link href={l.href} className="text-[13px] text-fg-muted transition-colors hover:text-fg">
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
