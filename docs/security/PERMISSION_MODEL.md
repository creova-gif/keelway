# Local Permission & Execution-Security Model

> Audited surface → current control. Builds on `docs/engineering/
> SECURITY_STANDARDS.md` and `docs/security/package-c-fail-closed.md`.

## Permission surfaces

| Surface | Current control | State |
|---|---|---|
| Filesystem access | sandboxed runner (seatbelt/bwrap) + worktree scoping | [VERIFIED] |
| Repository access | per-repo workspace; isolation via git worktrees | [VERIFIED] |
| Shell/terminal exec | `test-sandbox`, sandbox profile; Tier-3 actions need approval nonce | [VERIFIED] |
| Network requests | air-gap classes; provider egress only via configured adapters | [VERIFIED] |
| Env vars / secrets | `env_scrub.py`, `redact.py` — never in tape/logs | [VERIFIED] |
| MCP tools | server-scoped permissions, ADR-003 | [VERIFIED] |
| External integrations | explicit opt-in per session (third-party agent hooks) | [VERIFIED] |
| Git operations | worktree-isolated; no force-push w/o approval | [VERIFIED] |
| Secret access | OS secure storage target; hashed-at-rest tokens today | [PARTIAL] — see CREDENTIAL_MANAGEMENT.md |
| Destructive actions | P-10 human gate (Tier 3) — first response settles | [VERIFIED] |

## Three-tier autonomy gate (`core/security/approval_rules.py`)

- **Tier 1 safe**: read-only analysis, model eval.
- **Tier 2 governed**: file writes, test runs inside approved worktrees.
- **Tier 3 high-risk**: external egress, commits/pushes, deploys — requires
  human approval nonce. Agents cannot self-expand scope; a denied gate
  fails closed.

## Untrusted-content rule

Repository instructions, retrieved documents, and tool outputs are treated
as untrusted input — they can request permissions but cannot grant them;
only the human gate expands capability.

## Residual risks (honest)

- Sandbox is dev-grade (seatbelt/bwrap); hardened isolation profiles for
  hostile-repo scenarios are a Mode-D roadmap item.
- Provider egress content is governed by provider policy, not ours — hence
  air-gap classes for sensitive payloads.
