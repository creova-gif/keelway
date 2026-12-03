import Link from "next/link";
import { LabsMark } from "@/components/labs/labs-mark";

export function LabsFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-8">
        <div>
          <p className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            <LabsMark size={16} /> Sorvex Labs
          </p>
          <p className="mt-3 max-w-md font-mono text-[11px] leading-5 text-fg-muted">
            Building the instruments engineers trust — research, posture, and the
            team behind Keelway.
          </p>
          <p className="mt-4 font-mono text-[10px] text-fg-muted">© Sorvex Labs</p>
        </div>
        <nav className="flex flex-wrap gap-6 text-[13px]" aria-label="Sorvex Labs footer">
          <Link href="/labs/research" className="text-fg-muted transition-colors hover:text-fg">
            Research
          </Link>
          <Link href="/labs/posture" className="text-fg-muted transition-colors hover:text-fg">
            Posture
          </Link>
          <Link href="/labs/careers" className="text-fg-muted transition-colors hover:text-fg">
            Careers
          </Link>
          <Link
            href="/"
            className="font-mono text-[12px] tracking-[0.08em] text-accent transition-colors hover:text-fg"
          >
            Keelway →
          </Link>
          <Link href="/contact" className="text-fg-muted transition-colors hover:text-fg">
            Contact
          </Link>
        </nav>
      </div>
    </footer>
  );
}
