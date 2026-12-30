# KEEL-DOC-036 — Fundraising-Positioning Language Sweep

**Category:** DOCUMENTATION / PRODUCT-TRUTH
**Status:** READY_FOR_REVIEW
**Agent:** Devin
**Date:** 2026-12-30
**Branch:** `fix/keel-doc-fundraising-language`

## Objective

Remove accelerator/investor-application positioning from product code
docstrings, ADR headers, and task-planning references so the repository
reads as a product, not a fundraising artifact. Part of the portfolio-wide
CREOVA documentation directive.

## Changes

- `core/security/style.py`: module docstring — dropped "Implements Y
  Combinator RFS 'LLMs That Write Well'"; capability description retained.
- `core/security/airgap.py`: module docstring — dropped "Implements Y
  Combinator RFS 'AI for the Air-Gapped Economy'"; capability description
  retained.
- `docs/architecture/ADR-002`: "Consulted: Y Combinator Winter RFS (…)"
  → neutral research description; the decision record itself is unchanged.
- `docs/architecture/KEELWAY_AI_10_STAR_CEO_PLAN_REVIEW.md`: audience line
  "…Y Combinator Partners, Lead Enterprise Investors" → "Founders,
  Executive Team".
- `docs/agent-operations/tasks/KEEL-REL-061.md`: three references to "the
  owner's YC application" neutralized ("external references", "external
  consumers", owner-timed cutover kept).
- `tests/test_e2e_investor_journey.py` → `test_e2e_developer_journey.py`:
  file renamed; `test_complete_investor_demo_journey` →
  `test_complete_developer_journey`; `investor_demo_task_01` →
  `e2e_journey_task_01`; "investor demo capability" comment removed.
- `tests/test_phase17_sdk_and_yc_website.py`: docstring and assertion
  messages de-referenced ("Minimalist Public Website Curation",
  `yc_signal` → `site_signal`); filename retained (KEEL-SAFETY-024
  historical task binding).

## Intentionally kept (records of fact / legitimate features)

- `core/sdk/client.py`, `core/api/routes.py`, `core/eval/evidence_room.py`,
  `cli.py`, `core/studio/index.html`: the Investor & Enterprise Evidence
  Room (WP21) is a shipping due-diligence/audit-export feature, not
  fundraising positioning.
- `docs/audits/*`, `docs/superpowers/plans/*`, `decision-precedence.md`:
  historical records and governance text.
- `docs/audits/MARKET_AUDIT_2026-12-18.md`: "YC — HumanLayer" is a factual
  competitor citation.
- `KEEL-SAFETY-024` task history: completed-task record.

## Verification

- `python3 -m py_compile` clean on all edited Python files.
- No functional code changed; docstrings/comments/docs only.
