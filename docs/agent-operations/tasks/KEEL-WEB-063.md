# KEEL-WEB-063 — Agent-era surfaces: llms.txt, SKILL.md, agent setup prompt, gate-flow strip

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-04
- **Branch**: `feature/keel-web-063-agent-era-surfaces`

## Objective

Adopt the machine-readable + agent-onboarding patterns that agent-native
products ship: make Keelway discoverable and installable *by* coding agents,
not just for them. Also visualise the P-10 gate story as a state flow, and
deepen the labs research narrative. Removes `docs/research/AGENTRUN_UX_REVIEW.md`
per founder instruction ("don't add agent run on our repo") — patterns were
already extracted; the doc itself does not ship.

## Changes (`web-next/`)

### Machine-readable surfaces

- `src/app/llms.txt/route.ts` — `GET /llms.txt` (`text/plain`): H1 +
  blockquote summary, then Product / Developers / Repository / Sorvex Labs
  link sections, all absolute URLs off `SITE_URL`.
- `src/app/skill.md/route.ts` — `GET /skill.md` (`text/markdown`): SKILL.md
  with YAML frontmatter (`name`, `description`) — install one-liner, core
  surfaces, operating rules (privacy fail-closed, BYOK vault, P-10 gates,
  verify-before-claim), doc pointers.
- `src/app/docs/page.tsx` — new "For agents" group linking llms.txt,
  SKILL.md, OpenAPI spec, product facts.

### Agent onboarding

- `src/components/site/agent-setup-prompt.tsx` — client component: copyable
  paste-into-your-agent prompt (clone → quickstart → install.sh → `keelway
  dev` → localhost:8787) + links to SKILL.md/llms.txt.
- `src/app/downloads/page.tsx` — new "Set up with your coding agent" section
  between CLI/runtime and desktop blocks.

### P-10 state-flow strip

- `src/app/page.tsx` — "How a gated action flows" `<ol>`: 01 Agent acts →
  02 Policy gate → 03 Human approves (P-10) → 04 Receipt seals, with
  denied/timed-out gates noted as sealing too. Server-rendered, token-only
  styling, aria-labelled.

### Labs research narrative

- `src/app/labs/research/page.tsx` — "What a decision-gate record looks
  like" section: illustrative field list (candidate, baselines, task
  families, metrics, verdict, trace) explicitly labelled as shape-only —
  no fabricated results.

## Verification

- `npx tsc --noEmit` — clean (after `npm install` for
  `@neondatabase/serverless`, pre-existing stale node_modules)
- `npm run build` — green, `/llms.txt` + `/skill.md` registered (ƒ dynamic)
- `next start` smoke: `/llms.txt` 200 text/plain, `/skill.md` 200
  text/markdown, `/`, `/downloads`, `/labs/research`, `/docs` all 200

## Notes

- Route handlers (not `public/`) chosen for correct `content-type` — same
  pattern as `feed.xml/route.ts`.
- e2e route lists intentionally unchanged: these are text endpoints, not
  HTML pages.
