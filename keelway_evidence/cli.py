"""keelway-verify — standalone evidence CLI (the Wedge-G surface).

Subcommands:
    keygen   generate an ed25519 keypair for signing bundles
    record   ingest a real agent transcript -> signed evidence bundle
    check    verify a bundle offline (exit 1 on any failure)
    inspect  human-readable summary of a bundle
    lock     keelway.lock pin / verify / list (rug-pull + poisoning detection)
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .bundle import EvidencePolicy, EvidenceSource, produce_bundle, verify_bundle
from .lockfile import SQLiteSupplyChainLockEngine
from .signing import generate_keypair, load_private_key
from .transcripts import ADAPTERS, ingest


def _cmd_keygen(args) -> int:
    priv, pub = generate_keypair(Path(args.output))
    print(f"private key: {priv} (0600 — keep secret)")
    print(f"public key:  {pub}")
    return 0


def _cmd_record(args) -> int:
    key = load_private_key(Path(args.key))
    events, stats = ingest(args.format, Path(args.transcript))
    if not events:
        print("error: transcript produced zero events", file=sys.stderr)
        return 2
    bundle = produce_bundle(
        events,
        source=EvidenceSource(
            kind=args.format,
            detail={"file": str(Path(args.transcript).resolve())},
        ),
        policy=EvidencePolicy(
            bundle_id=args.bundle_id,
            org_id=args.org,
            allowed_tools=sorted({e["data"].get("tool") for e in events if e["type"] == "tool_call"} - {None}),
            allowed_repos=[args.repo] if args.repo else [],
        ),
        private_key=key,
    )
    out = Path(args.output)
    out.write_text(json.dumps(bundle.model_dump(), indent=2))
    print(f"events: {len(events)} ({json.dumps(stats)})")
    print(f"merkle_root: {bundle.merkle_root}")
    print(f"evidence bundle: {out}")
    return 0


def _cmd_check(args) -> int:
    data = json.loads(Path(args.bundle).read_text())
    expected = Path(args.key).read_text() if args.key else None
    ok, findings = verify_bundle(data, expected_public_key_pem=expected)
    if args.json:
        print(json.dumps({"ok": ok, "findings": findings}))
    else:
        for f in findings:
            print(("PASS " if ok else "FAIL ") + f)
    if args.github:
        _emit_github_result(args.bundle, data, ok, findings)
    return 0 if ok else 1


def _emit_github_result(bundle_path, data, ok, findings) -> None:
    """GitHub Actions output: annotations + $GITHUB_STEP_SUMMARY markdown."""
    name = Path(bundle_path).name
    for f in findings:
        if ok:
            print(f"::notice file={name}::{f}")
        else:
            print(f"::error file={name}::{f}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        rows = [
            "### keelway-verify evidence gate",
            "",
            "| field | value |",
            "|---|---|",
            f"| verdict | {'PASS verified' if ok else 'FAIL — ' + '; '.join(findings)} |",
            f"| schema | {data.get('schema_version', '?')} |",
            f"| merkle_root | `{data.get('merkle_root', '?')}` |",
            f"| events | {data.get('event_count', '?')} |",
            f"| policy | {data.get('policy', {}).get('bundle_id', '?')} org={data.get('policy', {}).get('org_id', '?')} |",
            "",
        ]
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write("\n".join(rows))


def _cmd_inspect(args) -> int:
    b = json.loads(Path(args.bundle).read_text())
    print(f"schema: {b['schema_version']}  created: {b['created_at']}")
    print(f"source: {b['source']['kind']}  {b['source']['detail'].get('file', '')}")
    print(f"policy: {b['policy']['bundle_id']} org={b['policy']['org_id']} v{b['policy']['version']}")
    print(f"merkle_root: {b['merkle_root']}  events: {b['event_count']}")
    print("---")
    for ev in b["events"]:
        t, d = ev["type"], ev.get("data", {})
        if t == "tool_call":
            print(f"  [{ev['seq']:>3}] TOOL  {d.get('tool')}: {str(d.get('command'))[:100]}")
        elif t == "tool_result":
            print(f"  [{ev['seq']:>3}] OUT   call={d.get('call_id')} ({d.get('chars', '?')} chars)")
        elif t == "agent_message":
            print(f"  [{ev['seq']:>3}] MSG   {d.get('role')}: {str(d.get('text_preview', ''))[:80]}")
        else:
            print(f"  [{ev['seq']:>3}] {t}")
    return 0


def _cmd_lock(args) -> int:
    engine = SQLiteSupplyChainLockEngine(db_path=args.db)
    try:
        if args.lock_cmd == "pin":
            tools = json.loads(Path(args.tools).read_text()) if args.tools else None
            res = engine.pin_mcp_lockfile(workspace_id=args.workspace, tools=tools)
        elif args.lock_cmd == "verify":
            tools = json.loads(Path(args.tools).read_text()) if args.tools else None
            res = engine.verify_mcp_lockfile(
                workspace_id=args.workspace, lockfile_id=args.lockfile_id,
                live_tools=tools, simulate_mode=args.simulate,
            )
        elif args.lock_cmd == "list":
            res = engine.list_mcp_lockfiles(workspace_id=args.workspace)
        elif args.lock_cmd == "verifications":
            res = engine.list_lock_verifications(workspace_id=args.workspace)
        else:
            raise SystemExit(f"unknown lock command {args.lock_cmd}")
        print(json.dumps(res, indent=2))
        return 0
    finally:
        engine.close()


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="keelway-verify", description="Evidence layer for AI agents: record, sign, verify.")
    sub = p.add_subparsers(dest="cmd", required=True)

    kg = sub.add_parser("keygen", help="generate ed25519 keypair")
    kg.add_argument("-o", "--output", required=True, help="private key path (.pub written alongside)")
    kg.set_defaults(fn=_cmd_keygen)

    rc = sub.add_parser("record", help="ingest transcript -> signed evidence bundle")
    rc.add_argument("--from", dest="format", required=True, choices=sorted(ADAPTERS))
    rc.add_argument("transcript", help="path to transcript file")
    rc.add_argument("-o", "--output", required=True, help="evidence bundle output path")
    rc.add_argument("--key", required=True, help="ed25519 private key (see keygen)")
    rc.add_argument("--org", default="local")
    rc.add_argument("--bundle-id", default="kev-local")
    rc.add_argument("--repo", default=None)
    rc.set_defaults(fn=_cmd_record)

    ck = sub.add_parser("check", help="verify bundle offline (non-zero on failure)")
    ck.add_argument("bundle")
    ck.add_argument("--json", action="store_true")
    ck.add_argument("--key", default=None, help="expected signer public key (.pub) — pins the trust anchor")
    ck.add_argument("--github", action="store_true", help="emit GH annotations + step summary")
    ck.set_defaults(fn=_cmd_check)

    ins = sub.add_parser("inspect", help="render bundle contents")
    ins.add_argument("bundle")
    ins.set_defaults(fn=_cmd_inspect)

    lk = sub.add_parser("lock", help="keelway.lock supply-chain pinning")
    lk_sub = lk.add_subparsers(dest="lock_cmd", required=True)
    for name in ("pin", "verify", "list", "verifications"):
        sp = lk_sub.add_parser(name)
        sp.add_argument("--workspace", default="default")
        sp.add_argument("--db", default=None, help="sqlite path (default .keelway/evidence_locks.db)")
        if name in ("pin", "verify"):
            sp.add_argument("--tools", default=None, help="tools JSON file (pin input / live verification)")
        if name == "verify":
            sp.add_argument("--lockfile-id", default=None)
            sp.add_argument("--simulate", default="clean", choices=["clean", "rug_pull", "poisoning"])
        sp.set_defaults(fn=_cmd_lock)

    args = p.parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":
    raise SystemExit(main())
