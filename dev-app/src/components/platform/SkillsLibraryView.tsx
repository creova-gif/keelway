import React, { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { FilterBar, FilterChips, SearchField } from "@/components/ui/FilterBar";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { SkillAuthorPanel } from "@/components/platform/SkillAuthorPanel";
import {
  fetchKstackSkills,
  type KstackSkillItem,
  type KstackSkillsSnapshot,
} from "@/lib/kstackSkillsApi";

function truncateDigest(digest: string | null): string {
  if (!digest) return "digest: bundled";
  const hex = digest.replace(/^sha256:/, "");
  return `sha256:${hex.slice(0, 12)}…${hex.slice(-6)}`;
}

function SkillContract({ skill }: { skill: KstackSkillItem }) {
  const inputEntries = Object.entries(skill.inputs);
  const outputEntries = Object.entries(skill.outputs);
  return (
    <div className="space-y-2 border-t border-border pt-2">
      {inputEntries.length > 0 ? (
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-muted">inputs</p>
          <dl className="mt-1 space-y-0.5">
            {inputEntries.map(([key, desc]) => (
              <div key={key} className="flex gap-2 font-mono text-[11px]">
                <dt className="shrink-0 text-accent">{key}</dt>
                <dd className="text-fg-muted">{desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {outputEntries.length > 0 ? (
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-muted">outputs</p>
          <dl className="mt-1 space-y-0.5">
            {outputEntries.map(([key, desc]) => (
              <div key={key} className="flex gap-2 font-mono text-[11px]">
                <dt className="shrink-0 text-accent">{key}</dt>
                <dd className="text-fg-muted">{desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      <p className="font-mono text-[11px] text-fg-muted" title={skill.digestSha256 ?? undefined}>
        {truncateDigest(skill.digestSha256)}
        {skill.pinned ? " · pinned" : ""}
      </p>
    </div>
  );
}

function SkillCard({ skill }: { skill: KstackSkillItem }) {
  const [expanded, setExpanded] = useState(false);
  const contractId = `skill-contract-${skill.id}`;
  return (
    <article className="flex flex-col gap-2 rounded-sm border border-border bg-canvas p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <code className="font-mono text-[11px] font-semibold text-accent">{skill.name}</code>
          <h3 className="mt-0.5 truncate text-xs font-semibold text-fg">{skill.id}</h3>
        </div>
        <span className="shrink-0 rounded-xs border border-border bg-chrome px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">
          {skill.role}
        </span>
      </div>
      <p className="text-xs leading-5 text-fg-muted">{skill.description}</p>
      {skill.permissions.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {skill.permissions.map((perm) => (
            <span
              key={perm}
              className="rounded-xs border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-fg-muted"
            >
              {perm}
            </span>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contractId}
        onClick={() => setExpanded((v) => !v)}
        className="mt-auto self-start font-mono text-[11px] text-accent transition-colors hover:text-fg"
      >
        {expanded ? "Hide contract" : "Show contract"}
      </button>
      {expanded ? (
        <div id={contractId}>
          <SkillContract skill={skill} />
        </div>
      ) : null}
    </article>
  );
}

export function SkillsLibraryView(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<KstackSkillsSnapshot | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [authoring, setAuthoring] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchKstackSkills().then((snap) => {
      if (!cancelled) setSnapshot(snap);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const skills = snapshot?.skills ?? [];
  const roles = useMemo(
    () => ["all", ...Array.from(new Set(skills.map((s) => s.role))).sort()],
    [skills],
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((s) => {
      if (roleFilter !== "all" && s.role !== roleFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [skills, roleFilter, search]);

  return (
    <section
      aria-label="KStack skills library"
      className="space-y-3 rounded-md border border-border-strong bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h2 className="text-sm font-semibold text-fg">Skills library</h2>
          <p className="text-xs text-fg-muted">
            Builtin KStack role skills — deterministic contracts, pinned digests, air-gap ready.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <SemanticBadge
            kind="opencore"
            detail={snapshot ? `${skills.length} skills` : "loading"}
          />
          {snapshot?.source === "bundled" ? (
            <SemanticBadge kind="queued" labelOverride="bundled catalog" />
          ) : null}
          {snapshot?.source === "unreachable" ? (
            <SemanticBadge kind="failed" labelOverride="registry unreachable" />
          ) : null}
          {snapshot ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAuthoring((v) => !v)}
              disabled={snapshot.source !== "registry"}
              title={
                snapshot.source !== "registry"
                  ? "Authoring requires the live /v1/kstack registry"
                  : undefined
              }
            >
              {authoring ? "Cancel" : "Author skill"}
            </Button>
          ) : null}
        </div>
      </div>

      {authoring && snapshot ? (
        <SkillAuthorPanel
          registryReachable={snapshot.source === "registry"}
          onClose={() => setAuthoring(false)}
          onAuthored={(skill) => {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    skills: [...prev.skills.filter((s) => s.name !== skill.name), skill],
                  }
                : prev,
            );
            setAuthoring(false);
          }}
        />
      ) : null}

      <FilterBar aria-label="Skills filters">
        <SearchField
          label="Search skills"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, id, or description"
          className="min-w-[220px] flex-1"
        />
        {roles.length > 2 ? (
          <FilterChips
            label="Filter by role"
            options={roles.map((r) => ({ value: r, label: r === "all" ? "All roles" : r }))}
            value={roleFilter}
            onChange={setRoleFilter}
          />
        ) : null}
      </FilterBar>

      {!snapshot ? (
        <div role="status" aria-busy="true" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} aria-hidden="true" className="kw-skeleton block h-28 w-full" />
          ))}
          <span className="sr-only">Loading skills catalog…</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          className="py-6"
          kicker="Filtered · 0"
          title="No skills match the current filters."
        />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((skill) => (
            <SkillCard key={skill.name} skill={skill} />
          ))}
        </div>
      )}

      <p className="font-mono text-[11px] text-fg-muted">
        {snapshot?.source === "registry"
          ? "Source: live /v1/kstack registry"
          : snapshot?.source === "unreachable"
            ? "Source: registry unreachable — no skills reported"
            : "Source: bundled catalog shipped with this build (registry unreachable)"}
        {" · revoked skills hidden"}
      </p>
    </section>
  );
}
