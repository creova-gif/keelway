# Onboarding & Offboarding

## First-run journey (target — desktop + CLI shared)

1. Launch — detect hardware/runtime readiness (`keelway doctor` exists).
2. **Choose mode**: Local only / Connected / Organization-managed.
   Mode A is one click, zero fields.
3. Provider setup — local runtime (Ollama/vLLM) detection first; BYOM key
   entry second (stored in OS secure storage, never the tape). Skippable.
4. Open/clone repository — filesystem picker, P-10 permission summary.
5. Permissions review — the three-tier gate explained; least-privilege
   defaults already enforced (`approval_rules.py`).
6. Workspace tour — dev-app Home surface (KEEL-APP-087 already provides
   the attention/agents/sovereignty overview).
7. First agent task → first output review → first receipt.
8. Resumable: onboarding state is runtime-local; interrupting and relaunching
   resumes (no remote state to lose).

Rules: optional steps skippable; no account prompt anywhere in Mode A;
a Mode-B/C feature prompts for auth **at the point of use** with the
reason stated.

## Cloud onboarding (when Mode B exists)

Register → verify email (magic link) → device authorization (browser →
`keelway://` deep link, no manual token paste) → seat/licence issued →
optional sync opt-in.

## Offboarding matrix

| Action | Effect on local | Irreversible? |
|---|---|---|
| Sign out of Keelway Cloud | none — drops to Mode A | no |
| Revoke a device | device loses cloud credential only | no |
| Disconnect a model provider | routing falls back (fail-closed for air-gap classes) | no |
| Disconnect git integration | local repo untouched | no |
| Cancel subscription | grace per `entitlements.py`, then community features remain | no |
| Delete cloud account | deletes cloud-side data only — **never local repos** | yes — confirm + export offer |
| Export cloud data | produces export bundle | no |
| Remove local project | user-dir project removed (its tape stays unless also purged) | yes — confirm |
| Uninstall Keelway | removes app + runtime; **source code never touched**; tapes/config remain in `~/.keelway` until user deletes | no — explain residue |
| Delete local app data | wipes `~/.keelway` (tapes, config, licenses) | yes — typed confirm |

Invariants: cloud deletion ≠ local deletion; uninstall ≠ source deletion;
every irreversible action gets a typed confirmation and, where data is
user-owned, an export offer first.
