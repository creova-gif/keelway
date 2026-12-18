# TODOS.md — Deferred work register

Deferrals recorded by `gstack-plan-ceo-review` whole-product review (2025-12-14, branch `feat/product-reconstruction`, mode HOLD SCOPE). Review doc: `docs/roadmap/WHOLE_PRODUCT_REVIEW.md`.

| Item | Deferred from | Reason | Revisit trigger | Ledger ref |
|---|---|---|---|---|
| R-16 Extensions UX — install/configure/permission-review flows for KHub skills; drop fake publisher tiers (D-012) | PRODUCT_RECONSTRUCTION P2 | Not pilot-blocking; skills install via CLI/API; signed-manifest surfaces just re-verified in terminology sweep | After first pilot install | D4 |
| R-18 PM+Product merge into Projects — issue/PRD UX on real persistence | PRODUCT_RECONSTRUCTION P2 | API verified (`/v1/platform/pm/issues`); merge is cosmetic IA, not pilot-evaluated | After pilot wave | D6 |
| R-21 Experience tiers — beginner→expert UI modes | PRODUCT_RECONSTRUCTION P3 | Unvalidated complexity; no external user has hit the complexity wall | After ≥2 pilots report IA confusion | D9 |
| R-22 Accessibility pass — semantic structure for all views | PRODUCT_RECONSTRUCTION P3 | Correct but not pilot-blocking | Before any enterprise sale (procurement question) | D10 |
| W-2 Desktop signing + bundled runtime — notarized `.dmg`, vendored Python, auto-update | Stated product surface ("desktop downloadable app") | Pilots install via converged curl installer + `keelway dev` web UI; signing is weeks of packaging orthogonal to demand validation | After ≥1 pilot converts / demand evidence exists; follow `docs/engineering/DESKTOP_DISTRIBUTION.md` 4-phase rollout | D13 |

**Kept in scope (this wave)**: R-15 Workflows UX re-scoped onto real `/v1/kflow/dags` + `/v1/workflows/*` routes (D3); R-17 Parallel sessions (D5); R-19 Approvals UX (D7); R-20 Admin surface (D8); R-23 Performance (D11); W-1 installer convergence (D12); W-3 pilot-outreach gate (D14).
