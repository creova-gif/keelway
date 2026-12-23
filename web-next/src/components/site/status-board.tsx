"use client";

import { useEffect, useState } from "react";

type ProbeState = "checking" | "operational" | "degraded" | "local";

const STATUS_LABEL: Record<ProbeState, string> = {
  checking: "CHECKING",
  operational: "OPERATIONAL",
  degraded: "DEGRADED",
  local: "LOCAL",
};

const STATUS_CLASS: Record<ProbeState, string> = {
  checking: "text-fg-muted",
  operational: "text-ok",
  degraded: "text-danger",
  local: "text-fg-muted",
};

function Row({ name, sub, state }: { name: string; sub: string; state: ProbeState }) {
  return (
    <li className="flex items-baseline justify-between gap-4 border-b border-border px-1 py-4 last:border-b-0">
      <div>
        <p className="text-[14px] font-medium text-fg">{name}</p>
        <p className="mt-0.5 font-mono text-[10px] text-fg-muted">{sub}</p>
      </div>
      <span className={`font-mono text-[10px] uppercase tracking-wide ${STATUS_CLASS[state]}`}>
        {STATUS_LABEL[state]}
      </span>
    </li>
  );
}

export function StatusBoard() {
  const [site, setSite] = useState<ProbeState>("checking");
  const [api, setApi] = useState<ProbeState>("checking");
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const probe = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const body = (await res.json()) as { status?: string };
        if (cancelled) return;
        const ok = res.ok && body.status === "ok";
        setSite(ok ? "operational" : "degraded");
        setApi(ok ? "operational" : "degraded");
        setCheckedAt(new Date().toISOString());
      } catch {
        if (cancelled) return;
        setSite("degraded");
        setApi("degraded");
        setCheckedAt(new Date().toISOString());
      }
    };
    void probe();
    const id = window.setInterval(probe, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return (
    <div>
      <ul aria-label="Hosted components" className="border-t border-border">
        <Row name="Website" sub="kora.creativeinnovationspace.workers.dev — this page" state={site} />
        <Row name="Site API" sub="/api/* — early access, health" state={api} />
      </ul>
      <ul aria-label="Local components" className="mt-8 border-t border-border">
        <Row name="Desktop app (macOS / Windows / Linux)" sub="runs on your machine — nothing hosted to monitor" state="local" />
        <Row name="CLI + local runtime" sub="runs on your machine — nothing hosted to monitor" state="local" />
        <Row name="Local web app" sub="localhost:8787 on your install — nothing hosted to monitor" state="local" />
        <Row name="Update feed" sub="GitHub Releases — versioned, checksum-signed" state="local" />
      </ul>
      {checkedAt && (
        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
          Last checked {new Date(checkedAt).toLocaleTimeString()} · probes every 30s
        </p>
      )}
    </div>
  );
}
