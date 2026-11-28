# Competitive Feature Matrix

> KEEL-PROD-044. Rows = capabilities from
> `PRODUCT_CAPABILITY_REGISTRY.md` (status = verified state, not
> marketing). Columns = the closest commercial comparators. Legend:
> ✅ native/verified · 🟡 partial/deferred · ⬜ absent. Cell claims about
> competitors reflect public posture as of 2026-11 — directional, not
> audited. Deep narrative: `KEELWAY_GLOBAL_COMPETITIVE_AND_EXPANSION_DEEP_DIVE.md`.

| Capability | Keelway | Cursor | Claude Code | Devin/Cognition | Copilot |
|---|---|---|---|---|---|
| Runs with no account / accountless | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Local-first runtime (zero forced egress) | ✅ | ⬜ | 🟡 | ⬜ | ⬜ |
| Open-weight inference (Ollama/vLLM) | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Frontier BYOK | ✅ | ✅ | ✅ | 🟡 | 🟡 |
| Air-gap egress refusal (hard 403) | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Cryptographic audit tape (Merkle) | ✅ | ⬜ | 🟡 | 🟡 | ⬜ |
| Three-tier autonomy gates (P-10) | ✅ | 🟡 | 🟡 | 🟡 | ⬜ |
| Multi-agent parallel worktrees | ✅ | 🟡 | 🟡 | ✅ | 🟡 |
| Phone approval channel | ✅ | ⬜ | ⬜ | 🟡 | ⬜ |
| Licence certs / offline entitlement | ✅ | ⬜ | ⬜ | ⬜ | ⬜ |
| Desktop app (native) | 🟡 feasibility | ✅ | ⬜ | 🟡 | 🟡 |
| Mobile device app | 🟡 blocked (MOB-006) | ⬜ | ⬜ | 🟡 | ⬜ |
| Cloud account / hosted service | ⬜ designed | ✅ | ✅ | ✅ | ✅ |
| Remote cloud execution | ⬜ Mode C | 🟡 | 🟡 | ✅ | 🟡 |
| SSO/SCIM enterprise | 🟡 deferred | ✅ | ✅ | ✅ | ✅ |
| Marketplace / plugin rail | ⬜ | 🟡 | 🟡 | 🟡 | ✅ |

## Reading

- Keelway's defensible wedge is the **entire left half of the table** —
  the rows where every competitor is blank. That's the local-first,
  sovereign-governance niche; it's real and verified, not positioning.
- The gap columns (cloud account, remote execution, SSO, marketplace)
  are all deliberate staging decisions in POST_AUDIT_EXECUTION_PLAN —
  each is a founder-gated build, not an oversight.
- Competitive risk to watch: any incumbent shipping "offline mode +
  signed audit" collapses the wedge. Recheck quarterly.
