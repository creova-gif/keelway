import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import {
  authorKstackSkill,
  validateKstackSkill,
  type KstackSkillItem,
} from "@/lib/kstackSkillsApi";

const SKILL_TEMPLATE = `---
name: my-custom-skill
version: 1.0.0
role: general
description: Describe what this skill does and when it applies.
permissions:
  - read
inputs:
  goal: free-text objective
outputs:
  report: free-text result
---

Write the skill instructions here. The body is the prompt contract that
governs how agents in this role execute the skill.
`;

interface SkillAuthorPanelProps {
  registryReachable: boolean;
  onAuthored: (skill: KstackSkillItem) => void;
  onClose: () => void;
}

export function SkillAuthorPanel({
  registryReachable,
  onAuthored,
  onClose,
}: SkillAuthorPanelProps): React.JSX.Element {
  const [source, setSource] = useState(SKILL_TEMPLATE);
  const [errors, setErrors] = useState<string[]>([]);
  const [validatedDigest, setValidatedDigest] = useState<string | null>(null);
  const [validatedFor, setValidatedFor] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [authoring, setAuthoring] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const canRegister =
    validatedDigest !== null && validatedFor === source && registryReachable;

  const registerNote = useMemo(() => {
    if (!registryReachable) {
      return "Registry unreachable — authoring requires the live /v1/kstack registry.";
    }
    if (validatedDigest === null) {
      return "Run validation before registering.";
    }
    if (validatedFor !== source) {
      return "Source changed since validation — re-validate before registering.";
    }
    return `Validated · ${validatedDigest}`;
  }, [registryReachable, validatedDigest, validatedFor, source]);

  async function runValidation(): Promise<void> {
    setValidating(true);
    setSubmitError(null);
    try {
      const result = await validateKstackSkill(source);
      setErrors(result.errors);
      setValidatedDigest(result.valid ? (result.skill?.digestSha256 ?? "unreported") : null);
      setValidatedFor(result.valid ? source : null);
    } finally {
      setValidating(false);
    }
  }

  async function runAuthor(): Promise<void> {
    if (!canRegister) return;
    setAuthoring(true);
    setSubmitError(null);
    try {
      const result = await authorKstackSkill(source);
      if (result.ok) {
        onAuthored(result.skill);
        return;
      }
      setSubmitError(result.error);
    } finally {
      setAuthoring(false);
    }
  }

  return (
    <section
      aria-label="Author custom skill"
      data-testid="skill-author-panel"
      className="space-y-3 rounded-md border border-border bg-surface-elevated p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-fg">Author custom skill</h3>
          <p className="font-mono text-[11px] text-fg-muted">
            SKILL.md source — validated against the KStack contract before
            registration, then persisted under .keelway/kstack/imported/.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      <label className="block">
        <span className="sr-only">SKILL.md source</span>
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          rows={14}
          spellCheck={false}
          className="w-full rounded-md border border-border bg-surface p-2 font-mono text-[11px] leading-5 text-fg focus:border-accent focus:outline-none"
          data-testid="skill-author-source"
        />
      </label>

      {errors.length > 0 ? (
        <ul
          aria-label="Validation errors"
          className="space-y-1 rounded-md border border-danger/40 bg-danger-subtle p-2"
        >
          {errors.map((err) => (
            <li key={err} className="font-mono text-[11px] text-danger">
              {err}
            </li>
          ))}
        </ul>
      ) : null}

      {validatedDigest !== null && validatedFor === source ? (
        <SemanticBadge kind="passed" labelOverride="validation passed" />
      ) : null}

      {submitError ? (
        <p role="alert" className="font-mono text-[11px] text-danger">
          {submitError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void runValidation()}
          disabled={validating || !source.trim() || !registryReachable}
        >
          {validating ? "Validating…" : "Validate"}
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={() => void runAuthor()}
          disabled={!canRegister || authoring}
        >
          {authoring ? "Registering…" : "Register skill"}
        </Button>
        <p className="font-mono text-[11px] text-fg-muted">{registerNote}</p>
      </div>
    </section>
  );
}
