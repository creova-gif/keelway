# 05 — Customer Discovery & Pilot Kit
Status: EVIDENCE-INFORMED (desk research applied; needs founder interview runs)
Date: 2026-12-20

## Who to interview (priority order)

1. **Platform/infra leads at companies with agents in production** (the 57.3% — LangChain 2026). Best signal on "security review blocked us" pain.
2. **Dev-tooling leads who ran an agent incident** — the forensic "what did it do" pain.
3. **Security/compliance reviewers who gate agent rollouts** — the 33% blocker persona; tests procurement-led vs dev-led motion.
4. **Solo/small-team agent power users** — approval-fatigue persona (claude-code issues prove the pain exists).

## Problem interview script (v2, evidence-informed)

1. Tell me about the last time an agent did something you couldn't fully explain afterward.
   - Probe: how did you reconstruct it? What did you wish you had? (Tests evidence/forensic pain vs theoretical)
2. Has a security/compliance review ever blocked or delayed an agent rollout? What did they ask for?
   - Probe: was "audit trail" the ask, or something else? (Tests wedge B/D vs wedge G framing)
3. How do you handle agent permissions today — allowlists, per-call prompts, something else?
   - Probe: how many prompts/day? Ever `--dangerously-skip-permissions`? (Tests approval-fatigue severity + workarounds)
4. How confident are you that evals would catch a regression in production? (Their answer maps to the 12% finding — probe what would raise it.)
5. **Hypothesis pitch (last 5 min):** "A tool that gives you a signed, exportable record of everything your agents ran, were allowed to run, and what passed — usable as a CI gate or audit artifact." Reaction?
   - Follow: would you install it as a GitHub Action? Pay for it? Who signs off?
6. Who else owns this problem at your company — you, security, platform?

## Kill signals (evidence that would break the recommendation in `04`)

- Nobody ranks "prove what happened" top-3 → evidence niche is a vitamin, observability absorbs it.
- Security pain is real but owned by compliance teams who only buy via procurement → solo-dev distribution is wrong; requires enterprise sales.
- Respondents say "Langfuse/LangSmith already gives me that" → differentiator collapses.
- Approval fatigue is real but solved by incumbent feature updates (Anthropic adds session-scoped approvals) → window closes.

## Pilot kit (for when a wedge is chosen)

- Landing-page test: 1-page description of the chosen wedge → 100 qualified clicks target, measure signup intent.
- Pilot offer: free 30-day instrumented run; success = they check evidence receipts weekly or gate blocks a real regression.
- Pricing probes: anchor vs LangSmith $39/seat, E2B $150/mo, Evalsi custom — test "dev-tool subscription" vs "compliance line item" framing.

## Founder actions (cannot be delegated)

- Schedule interviews (network, LangChain/Discord agent communities, claude-code issue reporters).
- Run 5–8 interviews before scoring gate re-opens; log notes → `evidence/interviews/`.
