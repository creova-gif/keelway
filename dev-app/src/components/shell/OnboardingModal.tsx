import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { Bosun } from "@/components/screens/Bosun";
import { COMPANION_LABEL, type CompanionState } from "@/lib/companion";
import { fetchSystemDoctor, openWorkspace } from "@/lib/api";
import type { DoctorCheckItem } from "@/lib/types";

export interface OnboardingCompletionPayload {
  workspacePath: string;
  branch?: string;
  doctorChecks: DoctorCheckItem[];
}

export interface OnboardingModalProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onComplete: (payload: OnboardingCompletionPayload) => void;
  onOpenSettingsLater?: () => void;
  initialStep?: 1 | 2;
  defaultWorkspacePath?: string;
  openWorkspaceFn?: typeof openWorkspace;
  fetchDoctorFn?: typeof fetchSystemDoctor;
}

export function OnboardingModal({
  open,
  onOpenChange,
  onComplete,
  onOpenSettingsLater,
  initialStep = 1,
  defaultWorkspacePath = "/workspace/keelway",
  openWorkspaceFn = openWorkspace,
  fetchDoctorFn = fetchSystemDoctor,
}: OnboardingModalProps): React.JSX.Element {
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [workspacePath, setWorkspacePath] = useState(defaultWorkspacePath);
  const [openedWorkspaceInfo, setOpenedWorkspaceInfo] = useState<{
    path: string;
    branch: string;
    filesCount: number;
  } | null>(null);
  const [doctorChecks, setDoctorChecks] = useState<DoctorCheckItem[]>([]);
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorError, setDoctorError] = useState<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const hasAutoLoadedDoctorRef = useRef(false);
  const wasOpenRef = useRef(open);
  const baseId = useId();
  const descId = `${baseId}-onboarding-desc`;
  const wsInputId = `${baseId}-workspace-path`;

  useEffect(() => {
    if (!open) {
      hasAutoLoadedDoctorRef.current = false;
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      setStep(initialStep);
      wasOpenRef.current = true;
    }
  }, [initialStep, open]);

  const runDoctor = useCallback(async () => {
    setDoctorLoading(true);
    setDoctorError(null);
    try {
      const checks = await fetchDoctorFn();
      setDoctorChecks(checks);
    } catch (err) {
      setDoctorError(err instanceof Error ? err.message : "System doctor check failed.");
    } finally {
      setDoctorLoading(false);
    }
  }, [fetchDoctorFn]);

  useEffect(() => {
    if (!open || step !== 2 || hasAutoLoadedDoctorRef.current) {
      return;
    }
    let cancelled = false;
    setDoctorLoading(true);
    setDoctorError(null);
    fetchDoctorFn()
      .then((checks) => {
        if (!cancelled) {
          hasAutoLoadedDoctorRef.current = true;
          setDoctorChecks(checks);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDoctorError(err instanceof Error ? err.message : "System doctor check failed.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDoctorLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchDoctorFn, open, step]);

  const handleOpenWorkspace = async () => {
    const trimmed = workspacePath.trim();
    if (!trimmed) {
      return;
    }
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const res = await openWorkspaceFn(trimmed);
      if (res.ok) {
        setOpenedWorkspaceInfo({
          path: res.path,
          branch: res.branch,
          filesCount: res.filesCount,
        });
      } else {
        setWorkspaceError("Unable to open workspace directory.");
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : "Unable to open workspace directory.",
      );
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const handleComplete = () => {
    onComplete({
      workspacePath: workspacePath.trim() || defaultWorkspacePath,
      branch: openedWorkspaceInfo?.branch,
      doctorChecks,
    });
    onOpenChange?.(false);
  };

  // Bosun reflects the onboarding workflow itself — never agent execution.
  const companionState: CompanionState =
    step === 1
      ? "idle"
      : doctorLoading
        ? "context_loading"
        : doctorChecks.some((c) => c.status === "failed")
          ? "failed"
          : doctorChecks.length > 0
            ? "plan_ready"
            : "idle";

  const renderDoctorBadge = (status: DoctorCheckItem["status"]): React.JSX.Element => {
    const spec =
      status === "ok"
        ? { dot: "bg-ok", text: "text-ok", label: "Passed" }
        : status === "warning"
          ? { dot: "bg-warning", text: "text-warning", label: "Warning" }
          : { dot: "bg-danger", text: "text-danger", label: "Failed" };
    return (
      <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${spec.text}`}>
        <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${spec.dot}`} />
        {spec.label}
      </span>
    );
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/65" />
        <Dialog.Content
          aria-describedby={descId}
          className="fixed start-1/2 top-[10%] z-50 flex w-full max-w-2xl -translate-x-1/2 flex-col overflow-hidden rounded-md border border-border-strong bg-surface text-fg shadow-modal rtl:translate-x-1/2"
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between gap-3 border-b border-border bg-chrome px-5 py-3.5">
            <div className="flex items-center gap-3">
              <Bosun state={companionState} variant="compact" className="shrink-0" />
              <div>
                <Dialog.Title className="text-sm font-semibold text-fg">
                  {step === 1
                    ? "Welcome to Keelway — Honest Sovereign Defaults"
                    : "Workspace & Local System Readiness"}
                </Dialog.Title>
                <Dialog.Description id={descId} className="mt-0.5 text-xs text-fg-muted">
                  {step === 1
                    ? "Step 1 of 2 · Review how models, human approvals, and network boundaries start on this machine."
                    : "Step 2 of 2 · Bind a local workspace directory and verify OS sandbox, OpenCore runtime, and audit ledger."}
                </Dialog.Description>
                <div className="mt-0.5 text-[10px] text-fg-dim" data-testid="onboarding-bosun-state">
                  Bosun · {COMPANION_LABEL[companionState]}
                </div>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-fg-muted">
              {`Step ${step} / 2`}
            </span>
          </div>

          {/* Step 1: 3 Transparent Sovereign Default Cards (Wireframe 12) */}
          {step === 1 ? (
            <div className="space-y-3 p-5">
              {/* Card 1: Local Model */}
              <div className="rounded-md border border-border-strong bg-canvas/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    Model
                  </div>
                  <SemanticBadge kind="opencore" />
                </div>
                <div className="mt-1 text-sm font-semibold text-fg">
                  Local ·{" "}
                  <code dir="ltr" className="unicode-bidi-isolate font-mono">
                    coder-7b v2.5.1
                  </code>
                </div>
                <p className="mt-1 text-xs text-fg-muted">
                  Runs on this machine via OpenCore
                </p>
              </div>

              {/* Card 2: P-10 Human-Only Approvals */}
              <div className="rounded-md border border-border-strong bg-canvas/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    Approvals
                  </div>
                  <SemanticBadge kind="locked" />
                </div>
                <div className="mt-1 text-sm font-semibold text-fg">Ask every time</div>
                <p className="mt-1 text-xs text-fg-muted">
                  Only a person, at this keyboard, can approve edits, commands, or network
                  calls
                </p>
              </div>

              {/* Card 3: Honest Network Setting */}
              <div className="rounded-md border border-border-strong bg-canvas/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    Network
                  </div>
                  <SemanticBadge kind="unmeasured" />
                </div>
                <div className="mt-1 text-sm font-semibold text-fg">Offline (setting)</div>
                <p className="mt-1 text-xs text-fg-muted">
                  {"Set to keep your use on this machine. Network use isn't measured yet."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-1">
                  <Button
                    size="md"
                    variant="ghost"
                    onClick={() => onOpenChange?.(false)}
                  >
                    Skip — workspace stays local
                  </Button>
                  <Button
                    size="md"
                    variant="ghost"
                    onClick={() => {
                      onOpenSettingsLater?.();
                      onOpenChange?.(false);
                    }}
                  >
                    Change in Settings later
                  </Button>
                </div>
                <Button
                  size="md"
                  variant="primary"
                  onClick={() => setStep(2)}
                >
                  Continue to workspace check
                </Button>
              </div>
            </div>
          ) : (
            /* Step 2: Workspace Selector & /v1/system/doctor Checks */
            <div className="space-y-4 p-5">
              <div className="space-y-1.5">
                <label
                  htmlFor={wsInputId}
                  className="block text-xs font-semibold text-fg"
                >
                  Workspace directory
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={wsInputId}
                    type="text"
                    dir="ltr"
                    value={workspacePath}
                    onChange={(e) => setWorkspacePath(e.target.value)}
                    className="unicode-bidi-isolate min-h-ctrl-md flex-1 rounded-sm border border-border-control bg-canvas px-3 py-1.5 font-mono text-xs text-fg focus:outline-none"
                  />
                  <Button
                    size="md"
                    variant="secondary"
                    loading={workspaceLoading}
                    onClick={handleOpenWorkspace}
                  >
                    Open workspace
                  </Button>
                </div>
                {openedWorkspaceInfo ? (
                  <p className="text-xs text-fg-muted">
                    Opened{" "}
                    <code dir="ltr" className="unicode-bidi-isolate font-mono text-fg">
                      {openedWorkspaceInfo.path}
                    </code>{" "}
                    on branch{" "}
                    <code dir="ltr" className="unicode-bidi-isolate font-mono text-fg">
                      {openedWorkspaceInfo.branch}
                    </code>{" "}
                    ({openedWorkspaceInfo.filesCount} files)
                  </p>
                ) : null}
                {workspaceError ? (
                  <p role="alert" className="text-xs text-danger">
                    {workspaceError}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    System Doctor (/v1/system/doctor)
                  </h3>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={doctorLoading}
                    onClick={runDoctor}
                  >
                    Re-run doctor
                  </Button>
                </div>
                {doctorError ? (
                  <p role="alert" className="text-xs text-danger">
                    {doctorError}
                  </p>
                ) : null}

                <ul className="divide-y divide-border rounded-md border border-border-strong bg-canvas/70">
                  {doctorChecks.map((check) => (
                    <li key={check.id} className="space-y-1 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-fg">
                          {check.label}
                        </span>
                        {renderDoctorBadge(check.status)}
                      </div>
                      <p className="text-xs text-fg-muted">{check.detail}</p>
                      {(check.status === "warning" || check.status === "failed") &&
                      check.remediation ? (
                        <p className="rounded-xs border border-warning/40 bg-warning-subtle px-2.5 py-1.5 font-mono text-[11px] text-fg">
                          {check.remediation}
                        </p>
                      ) : null}
                    </li>
                  ))}
                  {doctorChecks.length === 0 && !doctorLoading ? (
                    <li className="p-3 text-xs text-fg-muted">
                      No diagnostic checks reported yet.
                    </li>
                  ) : null}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button
                  size="md"
                  variant="ghost"
                  onClick={() => setStep(1)}
                >
                  Back to defaults
                </Button>
                <Button
                  size="md"
                  variant="primary"
                  onClick={handleComplete}
                >
                  Start using Keelway
                </Button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
