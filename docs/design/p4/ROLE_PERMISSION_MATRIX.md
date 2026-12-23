# P4 — Role & Permission Matrix

> T0 deliverable · 2026-12-22 · Ground truth: `core/security/rbac.py` `Role`/`Permission`/`ROLE_PERMISSIONS` and `core/security/auth.py` `require()` — **enforcement is server-side; the console only renders what the server already decided.**

## 1. Enforced roles (server-side, real)

| Role | Permissions (enforced) |
|---|---|
| `owner` | all (launch token = LOCAL_OWNER) |
| `admin` | execute_agent · approve_tier3 · manage_memories · export_datasets · view_audit_logs · approve_agent_steps |
| `engineer` | execute_agent · manage_memories · view_audit_logs |
| `auditor` | view_audit_logs |
| `phone` | approve_agent_steps (paired device; PHONE_ROUTES allowlist) |

`GET /v1/rbac/matrix` returns this live — the console can render the matrix from the server rather than hardcoding it.

## 2. Console personas → RBAC mapping

| Persona (founder #3/#5) | Maps to | Rationale |
|---|---|---|
| **Engineer** | `engineer` | runs tasks, reads evidence, cannot approve Tier-3 |
| **Security approver** | `admin` (approvals) + `auditor` (read-only review) | Approvals destination actionable only for roles holding `approve_tier3`/`approve_agent_steps` |
| **Infrastructure operator** | `admin`/`owner` | Environment destination (models, policies, deployment, tokens) |
| **Compliance reviewer** | `auditor` | Evidence destination read-only; export only via `export_datasets` (auditor lacks it → export button hidden/disabled with reason) |

## 3. Per-destination action matrix

| Destination · action | owner | admin | engineer | auditor | phone |
|---|---|---|---|---|---|
| Overview · view | ✓ | ✓ | ✓ | ✓ | – |
| Runs · execute task (`execute_agent`) | ✓ | ✓ | ✓ | – | – |
| Runs · view run/evidence-of-run | ✓ | ✓ | ✓ | ✓ | ✓ (steps only) |
| Approvals · approve Tier-3 (`approve_tier3`) | ✓ | ✓ | – | – | – |
| Approvals · approve agent step (`approve_agent_steps`) | ✓ | ✓ | – | – | ✓ |
| Evidence · view audit/bundles (`view_audit_logs`) | ✓ | ✓ | ✓ | ✓ | – |
| Evidence · export (`export_datasets`) | ✓ | ✓ | – | – | – |
| Environment · manage keys (`manage_keys`) | ✓ | – | – | – | – |
| Environment · view config | ✓ | ✓ | ✓* | ✓* | – |

`*` = view-only where the specific sub-endpoint's permission allows; console renders read-only affordances (founder #3: imported/insufficient-privilege surfaces are read-only, never silently actionable).

## 4. UI rules derived from the matrix

- `RoleBadge` renders the *resolved* principal role (from `current_principal`), not a user-selected persona — the badge is an honest claim.
- Every actionable control is gated by the server's response, not the client: render-disabled on 403/permission denial with `SurfaceState kind="restricted"` explaining the required permission.
- Approvals destination: approve/deny controls render only when `POST` actually succeeds for that role — pre-flight by calling the matrix/permission check, never by role-name guess alone.
- Phone role never reaches console routes outside PHONE_ROUTES — out of scope for console UI.
