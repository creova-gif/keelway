"use client";

import { useState } from "react";

const INPUT =
  "w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus:border-border-focus focus:outline-none";

const FOCUS_AREAS = [
  { value: "ai_engineer", label: "AI / platform engineering" },
  { value: "ml_researcher", label: "Applied ML research" },
  { value: "security_lead", label: "Security & governance" },
  { value: "cto_vp", label: "Engineering leadership" },
] as const;

/**
 * "No open roles" notify-me capture. Posts to the existing private
 * early-access intake with interest=careers — same fail-closed webhook,
 * rate limits, and KW- reference flow; no new public surface.
 */
export function CareerNotifyForm() {
  const [state, setState] = useState<"idle" | "pending" | "ok" | "unavailable" | "error">("idle");
  const [referenceId, setReferenceId] = useState("");

  if (state === "ok") {
    return (
      <div className="rounded-md border border-ok bg-ok-subtle p-6" role="status">
        <p className="text-sm font-medium text-fg">You&apos;re on the list.</p>
        <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">
          Reference <span className="font-mono text-fg">{referenceId}</span> — we&apos;ll reach out
          when a role opens that fits.
        </p>
      </div>
    );
  }

  if (state === "unavailable") {
    return (
      <p className="text-[13px] leading-relaxed text-fg-muted" role="status">
        The signup line is temporarily unavailable — email{" "}
        <a href="/contact" className="text-accent underline underline-offset-2 hover:text-fg">
          the lab
        </a>{" "}
        directly instead.
      </p>
    );
  }

  return (
    <form
      className="mt-8 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const email = data.get("email");
        const focus = data.get("focus");
        if (typeof email !== "string" || !email) return;
        setState("pending");
        try {
          const res = await fetch("/api/early-access", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email,
              interest: "careers",
              role: typeof focus === "string" && focus ? focus : "unspecified",
            }),
          });
          if (res.status === 503) {
            setState("unavailable");
            return;
          }
          const json = (await res.json()) as { ok?: boolean; referenceId?: string };
          if (res.ok && json.ok && typeof json.referenceId === "string") {
            setReferenceId(json.referenceId);
            setState("ok");
          } else {
            setState("error");
          }
        } catch {
          setState("error");
        }
      }}
    >
      <div>
        <label htmlFor="career-email" className="mb-2 block font-mono text-[11px] uppercase tracking-wide text-fg-muted">
          Email
        </label>
        <input id="career-email" name="email" type="email" required placeholder="name@example.com" className={INPUT} />
      </div>
      <div>
        <label htmlFor="career-focus" className="mb-2 block font-mono text-[11px] uppercase tracking-wide text-fg-muted">
          Interest (optional)
        </label>
        <select id="career-focus" name="focus" className={INPUT} defaultValue="">
          <option value="">Any role</option>
          {FOCUS_AREAS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        disabled={state === "pending"}
        className="h-[42px] rounded-sm bg-accent px-5 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {state === "pending" ? "Saving…" : "Notify me"}
      </button>
      {state === "error" && (
        <p className="text-[12px] text-fg-muted sm:col-span-3" role="alert">
          Could not record that — try again shortly.
        </p>
      )}
    </form>
  );
}
