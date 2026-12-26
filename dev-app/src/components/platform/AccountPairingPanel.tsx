import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import {
  createPhonePairingCode,
  fetchAuthTokens,
  fetchRuntimeFingerprint,
  revokeAuthToken,
  type AuthTokenRecord,
  type PhonePairingCode,
} from "@/lib/api";

/** Capability labels mirroring the backend ROLE_PERMISSIONS map (core/security/rbac.py). */
const ROLE_GRANTS: Record<string, string[]> = {
  owner: ["all permissions"],
  admin: ["execute agents", "approve tier-3", "manage memories", "export datasets", "view audit", "approve steps"],
  engineer: ["execute agents", "manage memories", "view audit"],
  auditor: ["view audit"],
  phone: ["approve agent steps"],
};

function tokenStatus(token: AuthTokenRecord, now: number): "paired" | "expired" | "revoked" {
  if (token.revokedAt) return "revoked";
  if (token.expiresAt && Date.parse(token.expiresAt) <= now) return "expired";
  return "paired";
}

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Account · optional panel (Paper 25.24 right rail).
 * Local-first by default — no account is required to run Keelway. Pairing is an
 * optional ceremony that mints a single-use code for the mobile companion; every
 * paired device is a scoped `phone`-role API token that can be revoked here.
 */
export function AccountPairingPanel(): React.JSX.Element {
  const [tokens, setTokens] = useState<AuthTokenRecord[] | null>(null);
  const [runtimeFingerprint, setRuntimeFingerprint] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pairingCode, setPairingCode] = useState<PhonePairingCode | null>(null);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    const list = await fetchAuthTokens();
    if (list === null) {
      setLoadFailed(true);
      setTokens(null);
    } else {
      setLoadFailed(false);
      setTokens(list);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void fetchRuntimeFingerprint().then(setRuntimeFingerprint);
  }, [refresh]);

  const pairedDevices = (tokens ?? []).filter((t) => t.role === "phone");

  const handleStartPairing = async () => {
    setPairingBusy(true);
    setPairingError(null);
    const result = await createPhonePairingCode();
    setPairingBusy(false);
    if (result === null) {
      setPairingError("Pairing codes require an owner session with key-management permission. The runtime did not return a code.");
      setPairingCode(null);
      return;
    }
    setPairingCode(result);
  };

  const handleRevoke = async (token: AuthTokenRecord) => {
    setRevokingId(token.id);
    setRevokeError(null);
    const ok = await revokeAuthToken(token.id);
    setRevokingId(null);
    if (!ok) {
      setRevokeError(`Could not revoke “${token.name}” — the runtime rejected the request.`);
      return;
    }
    setPairingCode(null);
    await refresh();
  };

  return (
    <section
      aria-label="Account — optional, local-first by default"
      className="space-y-3 rounded-md border border-border-strong bg-surface p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-fg">Account · optional</h2>
          <p className="text-xs text-fg-muted">
            Local-first by default — no account is required to run Keelway. Pairing is optional and only
            enables the mobile companion on your local network.
          </p>
        </div>
        <span className="rounded-xs border border-border bg-chrome px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">
          Local-first
        </span>
      </div>

      <div className="rounded-xs border border-border bg-chrome px-3 py-2 text-[11px] text-fg-muted">
        Pairing ceremony: the runtime mints a single-use code (shown once, only its hash is stored). The
        phone redeems it for a scoped <code className="font-mono">phone</code>-role token — approvals stay
        one-step-at-a-time and every session is revocable below.
      </div>

      {runtimeFingerprint ? (
        <div className="flex items-center gap-2 rounded-xs border border-border bg-chrome px-3 py-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-fg-dim">runtime fp</span>
          <code className="font-mono text-[11px] text-fg">{runtimeFingerprint}</code>
          <span className="text-[11px] text-fg-dim">— the paired phone shows the same value; compare before trusting a device</span>
        </div>
      ) : null}

      {pairingCode ? (
        <div role="status" className="space-y-1 rounded-xs border border-accent/40 bg-accent-subtle px-3 py-2">
          <div className="font-mono text-sm font-semibold tracking-widest text-accent">{pairingCode.code}</div>
          <p className="text-[11px] text-fg-muted">
            Single-use{pairingCode.expiresAt ? ` · expires ${formatWhen(pairingCode.expiresAt)}` : ""} — enter it
            in the mobile app before it expires. It will not be shown again.
          </p>
        </div>
      ) : null}

      {pairingError ? (
        <div role="alert" className="rounded-xs border border-danger/40 bg-danger-subtle px-3 py-2 text-[11px] text-danger">
          {pairingError}
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-fg-dim">Paired devices</h3>
          <Button size="sm" variant="secondary" disabled={pairingBusy} onClick={() => void handleStartPairing()}>
            {pairingBusy ? "Minting code…" : "Start pairing"}
          </Button>
        </div>

        {loadFailed || tokens === null ? (
          <p className="rounded-xs border border-border bg-chrome px-3 py-2 text-[11px] text-fg-muted">
            Device list unavailable — the runtime did not answer <code className="font-mono">/v1/auth/tokens</code>.
            Pairing and revocation require a reachable backend.
          </p>
        ) : pairedDevices.length === 0 ? (
          <p className="rounded-xs border border-border bg-chrome px-3 py-2 text-[11px] text-fg-muted">
            No paired devices. The companion app works fully offline against the last synced snapshot.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {pairedDevices.map((token) => {
              const status = tokenStatus(token, now);
              return (
                <li
                  key={token.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border bg-chrome px-3 py-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-medium text-fg">{token.name}</span>
                      <SemanticBadge
                        kind={status === "paired" ? "passed" : status === "expired" ? "reconfirm" : "failed"}
                        labelOverride={status}
                      />
                    </div>
                    <p className="font-mono text-[11px] text-fg-dim">
                      paired {formatWhen(token.createdAt)}
                      {token.lastUsedAt ? ` · last seen ${formatWhen(token.lastUsedAt)}` : " · never connected"}
                      {token.expiresAt ? ` · expires ${formatWhen(token.expiresAt)}` : ""}
                    </p>
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-fg-dim">grants</span>
                      {(ROLE_GRANTS[token.role] ?? [token.role || "unknown"]).map((grant) => (
                        <span
                          key={grant}
                          className="rounded-xs border border-border bg-surface px-1.5 py-px font-mono text-[11px] text-fg-muted"
                        >
                          {grant}
                        </span>
                      ))}
                    </div>
                  </div>
                  {status === "paired" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={revokingId === token.id}
                      onClick={() => void handleRevoke(token)}
                    >
                      {revokingId === token.id ? "Revoking…" : "Revoke"}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {revokeError ? (
          <div role="alert" className="rounded-xs border border-danger/40 bg-danger-subtle px-3 py-2 text-[11px] text-danger">
            {revokeError}
          </div>
        ) : null}
      </div>

      <p className="border-t border-border pt-2 text-[11px] text-fg-dim">
        Remote egress requires posture approval — a paired phone can never widen the air-gap boundary, and
        revoking a device takes effect on its next request.
      </p>
    </section>
  );
}
