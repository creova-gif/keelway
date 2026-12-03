// Generated from core/kstack/skills/*/SKILL.md — the builtin KStack role-skill catalog.
// Regenerate with scripts/export-kstack-skills-fixture.py if skills change.

export interface KstackSkillFixture {
  id: string;
  name: string;
  version: string;
  role: string;
  description: string;
  permissions: string[];
  inputs: Record<string, string>;
  outputs: Record<string, string>;
}

export const KSTACK_SKILLS_FIXTURE: readonly KstackSkillFixture[] = [
  {
    "id": "airgap-verify",
    "name": "kstack/airgap-verify",
    "version": "1.0.0",
    "role": "compliance_auditor",
    "description": "Run the air-gap compliance audit and enforce zero unauthorized cloud egress before classified or private workloads execute.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "workspace_id": "Workspace to audit",
      "scope": "Optional check subset to run"
    },
    "outputs": {
      "verdict": "COMPLIANT or NON_COMPLIANT audit outcome",
      "checks": "Per-check results with severity and detail",
      "attestation_sha256": "Sealed attestation hash of the audit record"
    }
  },
  {
    "id": "approval-grant",
    "name": "kstack/approval-grant",
    "version": "1.0.0",
    "role": "policy_admin",
    "description": "Manage standing approval rules \u2014 scoped, model-and-prompt-bound grants that let matching agent actions run without re-asking.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "tool_name": "Tool the grant covers (edit_file, write_file, run_command)",
      "scope": "Exact command or relative path glob the grant is limited to",
      "model_id": "Model the grant is bound to",
      "prompt_version": "Prompt version the grant is bound to"
    },
    "outputs": {
      "rule_id": "Persisted standing rule identifier",
      "revoked": "Boolean outcome for revoke operations",
      "drifted": "Boolean flag when a rule's binding no longer matches the active model/prompt"
    }
  },
  {
    "id": "cost-ledger",
    "name": "kstack/cost-ledger",
    "version": "1.0.0",
    "role": "economics_auditor",
    "description": "Read the platform cost ledger for exact per-model token, spend, and OpenCore-versus-cloud savings accounting.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "model_id": "Optional model filter",
      "window": "Optional aggregation window"
    },
    "outputs": {
      "total_cost_usd": "Aggregate billed cloud expenditure",
      "entries_recorded": "Number of ledger entries",
      "per_model": "Per-model cost breakdown",
      "savings_usd": "Quantified open-weight savings versus cloud spend"
    }
  },
  {
    "id": "finops-forecast",
    "name": "kstack/finops-forecast",
    "version": "1.0.0",
    "role": "finops_analyst",
    "description": "Forecast OpenCore local-inference savings versus BYOM external API spend using the platform cost ledger and quota simulator.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "window_days": "Lookback window for usage aggregation",
      "projected_tokens": "Optional forward token volume to price"
    },
    "outputs": {
      "local_spend_usd": "OpenCore spend for the window",
      "external_spend_usd": "BYOM/vendor spend for the window",
      "savings_usd": "Quantified delta between the two paths",
      "projection": "Forward cost estimate at the projected volume"
    }
  },
  {
    "id": "flight-tape-verify",
    "name": "kstack/flight-tape-verify",
    "version": "1.0.0",
    "role": "auditor",
    "description": "Verify Merkle hash-chain integrity of flight recorder tapes and produce sealed verification receipts for agent executions.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "trace_id": "Optional specific tape segment to verify; omitted verifies the full chain"
    },
    "outputs": {
      "chain_valid": "Boolean Merkle-chain integrity verdict",
      "first_bad_seq": "Sequence index of the first integrity break when invalid",
      "receipt_sha256": "Sealed verification receipt hash"
    }
  },
  {
    "id": "golden-eval",
    "name": "kstack/golden-eval",
    "version": "1.0.0",
    "role": "eval_engineer",
    "description": "Run the golden evaluation benchmark, seal evaluation receipts, and compare drift between candidate and reference runs.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "model_name": "Model identifier to evaluate",
      "save_receipt": "Persist the cryptographic evaluation receipt",
      "compare_to": "Optional prior receipt or model to drift-compare against"
    },
    "outputs": {
      "receipt_id": "Sealed evaluation receipt identifier",
      "pass_at_1": "Pass@1 rate across the benchmark tasks",
      "drift": "Drift comparison outcome when a reference is supplied"
    }
  },
  {
    "id": "investigate",
    "name": "kstack/investigate",
    "version": "1.0.0",
    "role": "debugger",
    "description": "Systematic root-cause debugging, error trace capture, and minimal defect reproduction without speculative edits.",
    "permissions": [
      "read",
      "execute_restricted"
    ],
    "inputs": {
      "error_trace": "Stack trace or failure log",
      "failing_test": "Optional failing test command or file"
    },
    "outputs": {
      "reproduced": "Boolean indicator if defect was confirmed",
      "root_cause": "Detailed diagnosis of demonstrated defect",
      "affected_components": "List of culpable file paths and symbols",
      "minimal_repro": "Minimal reproducer script or test command"
    }
  },
  {
    "id": "kbrain-fact",
    "name": "kstack/kbrain-fact",
    "version": "1.0.0",
    "role": "knowledge_curator",
    "description": "Record and query scope-governed KBrain memory facts with ACL boundaries and secret-leakage protection.",
    "permissions": [
      "read",
      "execute_restricted"
    ],
    "inputs": {
      "key": "Stable fact key (e.g. arch.storage_engine)",
      "statement": "Fact statement to record",
      "scope": "agent, project, or org ACL scope"
    },
    "outputs": {
      "fact_id": "Persisted fact identifier",
      "scope": "Effective ACL scope applied",
      "matched": "Matching facts returned on query operations"
    }
  },
  {
    "id": "kflow-orchestrate",
    "name": "kstack/kflow-orchestrate",
    "version": "1.0.0",
    "role": "orchestrator",
    "description": "Execute KFlow DAG workflows and multi-agent team plans, returning sealed proof packets for every run.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "goal": "Natural-language objective to plan or execute",
      "workflow_id": "Optional registered KFlow workflow to run directly"
    },
    "outputs": {
      "run_id": "Execution run identifier recorded on the flight tape",
      "nodes_executed": "Count of DAG nodes that ran to completion",
      "proof_packet_sha256": "Sealed proof packet hash attesting to the run",
      "duration_ms": "Wall-clock execution time"
    }
  },
  {
    "id": "mesh-verify",
    "name": "kstack/mesh-verify",
    "version": "1.0.0",
    "role": "mesh_operator",
    "description": "Inspect edge-mesh peer health and delegation state, and verify delegated executions against their sealed proofs.",
    "permissions": [
      "read",
      "execute_restricted"
    ],
    "inputs": {
      "action": "status, peers, delegate, heartbeat, or prune",
      "peer_id": "Target peer for delegate or heartbeat actions"
    },
    "outputs": {
      "peers": "Live peer inventory with health state",
      "delegation": "Delegation outcome and proof reference for delegate actions",
      "pruned": "Stale peers removed for prune actions"
    }
  },
  {
    "id": "modernize",
    "name": "kstack/modernize",
    "version": "1.0.0",
    "role": "engineer",
    "description": "Dependency upgrade analysis, deprecated API call site detection, and safe migration path planning.",
    "permissions": [
      "read",
      "draft"
    ],
    "inputs": {
      "dependency_name": "Target package or library name",
      "target_version": "Desired version constraint or semver tag"
    },
    "outputs": {
      "breaking_changes": "List of breaking syntax or behavior modifications",
      "deprecated_apis": "List of culpable call sites in the repository",
      "migration_steps": "Ordered steps to update imports and invocations"
    }
  },
  {
    "id": "p10-gate",
    "name": "kstack/p10-gate",
    "version": "1.0.0",
    "role": "gatekeeper",
    "description": "Evaluate and record P-10 human approval decisions for Tier-3 agent actions through the governed approval endpoint with sealed receipts.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "task_id": "Identifier of the pending gated task awaiting human decision",
      "decision": "approve, deny, or allow_always grant scope"
    },
    "outputs": {
      "receipt_id": "Sealed approval receipt identifier recorded on the flight tape",
      "rule_id": "Standing approval rule id when allow_always persisted a rule",
      "decision_recorded": "Boolean confirming the decision reached the ledger"
    }
  },
  {
    "id": "plan",
    "name": "kstack/plan",
    "version": "1.0.0",
    "role": "architect",
    "description": "Architectural decomposition, file path planning, and risk blast radius estimation.",
    "permissions": [
      "draft"
    ],
    "inputs": {
      "goal": "Engineering goal or intent description",
      "repo_context": "Repository structure and recent commits"
    },
    "outputs": {
      "plan_steps": "List of ordered mutation steps",
      "files_affected": "List of target file paths",
      "blast_radius": "Low, Medium, or High"
    }
  },
  {
    "id": "qa",
    "name": "kstack/qa",
    "version": "1.0.0",
    "role": "qa_lead",
    "description": "Test execution, failure reproduction, and regression verification in restricted sandboxes.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "test_command": "Command line string for test runner",
      "expected_outcome": "PASS or FAIL reproduction"
    },
    "outputs": {
      "passed": "Boolean test outcome",
      "exit_code": "Process return status",
      "duration_ms": "Wall-clock test execution time",
      "stdout_summary": "Truncated test output"
    }
  },
  {
    "id": "repomap-sync",
    "name": "kstack/repomap-sync",
    "version": "1.0.0",
    "role": "general",
    "description": "Incremental AST symbol extraction, call hierarchy indexing, and KBrain project fact synchronization with zero cloud egress.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "max_tokens": "Context budget limit for condensed repository map"
    },
    "outputs": {
      "repo_map": "Condensed AST symbol map for prompt augmentation",
      "total_files": "Count of scanned and indexed files",
      "symbols_indexed": "Count of extracted class, function, and method symbols"
    }
  },
  {
    "id": "review",
    "name": "kstack/review",
    "version": "1.0.0",
    "role": "reviewer",
    "description": "AST diff analysis, secret leakage detection, and gate integrity auditing.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "diff": "Unified diff content or patch",
      "files": "Modified file paths list"
    },
    "outputs": {
      "verdict": "APPROVED, CHANGES_REQUESTED, or BLOCKED",
      "findings": "List of security or logic warnings",
      "gate_integrity_pass": "Boolean check on permission gates"
    }
  },
  {
    "id": "sbom-audit",
    "name": "kstack/sbom-audit",
    "version": "1.0.0",
    "role": "supply_chain_auditor",
    "description": "Generate and inspect the CycloneDX SBOM for dependency inventory, license posture, and supply-chain evidence.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "format": "SBOM serialization (cyclonedx JSON)",
      "include_dev": "Include development dependencies"
    },
    "outputs": {
      "sbom": "CycloneDX document payload",
      "component_count": "Enumerated dependency count",
      "licenses": "License distribution across components"
    }
  },
  {
    "id": "schedule-ops",
    "name": "kstack/schedule-ops",
    "version": "1.0.0",
    "role": "automation_operator",
    "description": "List, create, and audit scheduled automations \u2014 cron and webhook triggers bound to governed KFlow executions.",
    "permissions": [
      "read",
      "execute_restricted"
    ],
    "inputs": {
      "action": "list or create",
      "spec": "Schedule definition for create (trigger, cadence, target workflow)"
    },
    "outputs": {
      "schedules": "Registered schedule inventory on list",
      "schedule_id": "Persisted schedule identifier on create"
    }
  },
  {
    "id": "security",
    "name": "kstack/security",
    "version": "1.0.0",
    "role": "sec_lead",
    "description": "STRIDE threat modeling, NIST SP 800-53 SC-7 air-gap auditing, and SCA vulnerability scanning.",
    "permissions": [
      "read"
    ],
    "inputs": {
      "manifest_path": "Path to project manifest or code tree",
      "threat_scope": "Target attack surface"
    },
    "outputs": {
      "threats_identified": "Count of identified risk vectors",
      "airgap_compliant": "Boolean compliance with zero-egress policy",
      "sca_risk_level": "LOW, MEDIUM, or HIGH"
    }
  },
  {
    "id": "ship",
    "name": "kstack/ship",
    "version": "1.0.0",
    "role": "release_lead",
    "description": "Release qualification, test gate verification, signed flight tape sealing, and release receipt generation.",
    "permissions": [
      "read",
      "execute_restricted"
    ],
    "inputs": {
      "target_ref": "Git commit or branch to qualify",
      "required_gates": "List of verification gates (unit, e2e, security, live_model)"
    },
    "outputs": {
      "qualified": "Boolean release readiness decision",
      "passed_gates": "List of successfully completed verification gates",
      "flight_tape_sha256": "Cryptographic hash of sealed flight tape",
      "receipt_id": "Unique signed release receipt ID"
    }
  },
  {
    "id": "wcag-aa",
    "name": "kstack/wcag-aa",
    "version": "1.0.0",
    "role": "accessibility_auditor",
    "description": "Enforce WCAG 2.2 AA on rendered surfaces \u2014 semantic landmarks, keyboard reachability, focus visibility, zero axe-core violations.",
    "permissions": [
      "read",
      "execute_restricted"
    ],
    "inputs": {
      "surface": "Route or view identifier to audit (e.g. /app, a platform view id)",
      "mode": "audit or remediate"
    },
    "outputs": {
      "verdict": "PASS or FAIL against the zero-violation gate",
      "violations": "axe-core violation list with rule ids and affected nodes",
      "remediations": "Ordered fix list when mode is remediate"
    }
  },
  {
    "id": "worktree-isolate",
    "name": "kstack/worktree-isolate",
    "version": "1.0.0",
    "role": "operator",
    "description": "Create isolated git worktrees and checkpoints so agent edits land in a disposable boundary with a real rollback path.",
    "permissions": [
      "execute_restricted"
    ],
    "inputs": {
      "task_name": "Slug identifying the agent task for branch and worktree naming",
      "goal": "Summary recorded against the checkpoint"
    },
    "outputs": {
      "worktree_id": "Created worktree identifier under .keelway/worktrees",
      "branch": "Dedicated task branch for the agent's edits",
      "checkpoint_id": "Pre-edit snapshot usable for restore"
    }
  }
] as const;
