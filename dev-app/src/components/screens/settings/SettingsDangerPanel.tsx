import React, { useEffect, useRef, useState } from "react";
import { SettingsPanelHeader } from "@/components/screens/settings/SettingsPanelHeader";
import { Button } from "@/components/ui/Button";
import {
  fetchApprovalRules,
  revokeApprovalRule,
} from "@/lib/api";
import type { ApprovalRuleItem } from "@/lib/types";

/* ==========================================================================
   Danger zone — artboard 25.19 / ACCESSIBILITY_V2 §Danger zone
   Destructive workspace actions, each behind an explicit armed two-step
   confirmation. Semantically grouped via role="group" + heading; visually
   separated by danger tokens. Only actions that exist are offered — there
   is deliberately no fabricated "factory reset".
   ========================================================================== */

export interface SettingsDangerPanelProps {
  /** Controlled rules state; when omitted the panel fetches and owns them
   *  (same contract as SettingsPermissionsPanel). */
  scopedRules?: ApprovalRuleItem[];
  onUpdateScopedRules?: (nextRules: ApprovalRuleItem[]) => void;
  fetchRulesFn?: typeof fetchApprovalRules;
  revokeRuleFn?: typeof revokeApprovalRule;
  onResetPreferences?: () => void;
}

export function SettingsDangerPanel({
  scopedRules: controlledRules,
  onUpdateScopedRules,
  fetchRulesFn = fetchApprovalRules,
  revokeRuleFn = revokeApprovalRule,
  onResetPreferences,
}: SettingsDangerPanelProps): React.JSX.Element {
  const isControlled = controlledRules !== undefined;
  const [uncontrolledRules, setUncontrolledRules] = useState<ApprovalRuleItem[]>([]);
  const scopedRules = isControlled ? controlledRules : uncontrolledRules;
  const commitRules = (next: ApprovalRuleItem[]) => {
    if (!isControlled) setUncontrolledRules(next);
    onUpdateScopedRules?.(next);
  };

  const [rulesLoading, setRulesLoading] = useState(!isControlled);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [rulesBusy, setRulesBusy] = useState(false);
  const [armedRevokeAll, setArmedRevokeAll] = useState(false);
  const [revokeNotice, setRevokeNotice] = useState<string | null>(null);

  const [armedReset, setArmedReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const mountedRef = useRef(true);
  const fetchRulesRef = useRef(fetchRulesFn);
  fetchRulesRef.current = fetchRulesFn;
  const onUpdateRulesRef = useRef(onUpdateScopedRules);
  onUpdateRulesRef.current = onUpdateScopedRules;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isControlled) return;
    let cancelled = false;
    setRulesLoading(true);
    fetchRulesRef
      .current()
      .then((res) => {
        if (!cancelled) {
          setUncontrolledRules(res.rules);
          onUpdateRulesRef.current?.(res.rules);
          setRulesError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRulesError(
            err instanceof Error ? err.message : "Standing rules could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setRulesLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isControlled]);

  const handleRevokeAll = async () => {
    if (rulesBusy || rulesLoading || scopedRules.length === 0) return;
    if (!armedRevokeAll) {
      setArmedRevokeAll(true);
      setRevokeNotice(null);
      return;
    }
    setArmedRevokeAll(false);
    setRulesBusy(true);
    setRevokeNotice(null);
    const results = await Promise.allSettled(
      scopedRules.map((rule) => revokeRuleFn(rule.id)),
    );
    if (!mountedRef.current) return;
    const kept = scopedRules.filter((_, idx) => results[idx]!.status === "rejected");
    commitRules(kept);
    setRevokeNotice(
      kept.length > 0
        ? `${kept.length} rule${kept.length === 1 ? "" : "s"} could not be revoked — still active.`
        : `All ${scopedRules.length} approval rule${scopedRules.length === 1 ? "" : "s"} revoked for this workspace.`,
    );
    setRulesBusy(false);
  };

  const handleResetPreferences = () => {
    if (!armedReset) {
      setArmedReset(true);
      setResetDone(false);
      return;
    }
    setArmedReset(false);
    onResetPreferences?.();
    setResetDone(true);
  };

  return (
    <div className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="Danger zone"
        purpose="Destructive workspace actions. Every action requires an explicit armed confirmation and affects this workspace only."
      />

      <div role="group" aria-label="Danger zone" className="space-y-3">
        <section
          aria-label="Revoke all approval rules"
          className="space-y-3 rounded-md border border-danger/60 bg-danger-subtle/40 p-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-danger">Revoke all approval rules</h3>
            <p className="text-xs text-fg-muted">
              Deletes every standing P-10 approval rule in this workspace&apos;s{" "}
              <code className="font-mono text-fg">.keelway/</code> directory. Agents will ask
              again for every gated action.
            </p>
          </div>
          {rulesError ? (
            <p role="alert" className="rounded-xs border border-danger bg-danger-subtle px-2 py-1 text-xs text-fg">
              {rulesError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant={armedRevokeAll ? "primary" : "danger-ghost"}
              disabled={rulesBusy || rulesLoading || scopedRules.length === 0}
              onClick={() => void handleRevokeAll()}
            >
              {rulesBusy
                ? "Revoking…"
                : rulesLoading
                  ? "Loading rules…"
                  : armedRevokeAll
                    ? `Confirm revoke all (${scopedRules.length})`
                    : `Revoke all (${scopedRules.length})`}
            </Button>
            {armedRevokeAll ? (
              <Button size="sm" variant="ghost" onClick={() => setArmedRevokeAll(false)}>
                Cancel
              </Button>
            ) : null}
            {scopedRules.length === 0 && !rulesLoading && !rulesError ? (
              <span className="font-mono text-[11px] text-fg-dim">no standing rules</span>
            ) : null}
          </div>
          {revokeNotice ? (
            <p role="status" className="text-xs text-fg-muted">{revokeNotice}</p>
          ) : null}
        </section>

        <section
          aria-label="Reset appearance and accessibility preferences"
          className="space-y-3 rounded-md border border-danger/60 bg-danger-subtle/40 p-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-danger">Reset appearance &amp; accessibility</h3>
            <p className="text-xs text-fg-muted">
              Restores theme (dark), contrast (standard), density (default), locale (en-US), and
              reduce-motion (off) to factory defaults. Workspace data is untouched.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant={armedReset ? "primary" : "danger-ghost"}
              onClick={handleResetPreferences}
            >
              {armedReset ? "Confirm reset" : "Reset preferences"}
            </Button>
            {armedReset ? (
              <Button size="sm" variant="ghost" onClick={() => setArmedReset(false)}>
                Cancel
              </Button>
            ) : null}
            {resetDone ? (
              <span role="status" className="font-mono text-[11px] text-fg-muted">
                preferences reset
              </span>
            ) : null}
          </div>
        </section>
      </div>

      <p className="text-xs text-fg-dim">
        There is no factory reset in this build — runtime tapes, vault contents, workspaces, and
        model weights are never deleted from settings.
      </p>
    </div>
  );
}
