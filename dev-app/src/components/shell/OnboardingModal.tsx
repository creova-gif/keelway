import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { Bosun } from "@/components/screens/Bosun";
import { COMPANION_LABEL, type CompanionState } from "@/lib/companion";
import { fetchOpenCoreWeights, fetchSystemDoctor, openWorkspace } from "@/lib/api";
import type { DoctorCheckItem, OpenCoreWeightItem } from "@/lib/types";

export type OnboardingRoutingPolicy = "local_first" | "local_only";

export interface OnboardingCompletionPayload {
  workspacePath: string;
  branch?: string;
  doctorChecks: DoctorCheckItem[];
  routingPolicy: OnboardingRoutingPolicy;
  defaultModel: string;
  defaultModelLabel: string;
  firstTask?: string;
}

export interface OnboardingModalProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onComplete: (payload: OnboardingCompletionPayload) => void;
  onOpenSettingsLater?: () => void;
  initialStep?: 1 | 2 | 3 | 4;
  defaultWorkspacePath?: string;
  openWorkspaceFn?: typeof openWorkspace;
  fetchDoctorFn?: typeof fetchSystemDoctor;
  fetchWeightsFn?: typeof fetchOpenCoreWeights;
}

const STEP_TITLES: Record<number, { title: string; desc: string }> = {
  1: {
    title: "Welcome to Keelway — Verify Runtime",
    desc: "Review sovereign defaults and verify the runtime — every check lands on the Evidence tape.",
  },
  2: {
    title: "Model Provider & Routing",
    desc: "Choose the default model and how requests route — adjustable later under Settings.",
  },
  3: {
    title: "Bind a Workspace",
    desc: "Point Keelway at the directory the agent may inspect and modify — every action is recorded.",
  },
  4: {
    title: "First Task",
    desc: "Optionally seed the first task objective — it lands in Runs, gated until a person approves.",
  },
};

export function OnboardingModal({
  open,
  onOpenChange,
  onComplete,
  onOpenSettingsLater,
  initialStep = 1,
  defaultWorkspacePath = "",
  openWorkspaceFn = openWorkspace,
  fetchDoctorFn = fetchSystemDoctor,
  fetchWeightsFn = fetchOpenCoreWeights,
}: OnboardingModalProps): React.JSX.Element {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(initialStep);
  const [workspacePath, setWorkspacePath] = useState(defaultWorkspacePath);
  const [openedWorkspaceInfo, setOpenedWorkspaceInfo] = useState<{
    path: string;
    branch: string | null;
    filesCount: number | null;
  } | null>(null);
  const [doctorChecks, setDoctorChecks] = useState<DoctorCheckItem[]>([]);
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorError, setDoctorError] = useState<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [routingPolicy, setRoutingPolicy] = useState<OnboardingRoutingPolicy>("local_first");
  const [defaultModel, setDefaultModel] = useState("keelway-reasoning:14b");
  const [firstTask, setFirstTask] = useState("");
  const [weights, setWeights] = useState<OpenCoreWeightItem[] | null>(null);

  const hasAutoLoadedDoctorRef = useRef(false);
  const wasOpenRef = useRef(open);
  const baseId = useId();
  const descId = `${baseId}-onboarding-desc`;
  const wsInputId = `${baseId}-workspace-path`;
  const taskInputId = `${baseId}-first-task`;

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
    if (!open || step !== 1 || hasAutoLoadedDoctorRef.current) {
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

  useEffect(() => {
    if (!open || weights !== null) {
      return;
    }
    let cancelled = false;
    fetchWeightsFn()
      .then((w) => {
        if (!cancelled) setWeights(w);
      })
      .catch(() => {
        if (!cancelled) setWeights([]);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchWeightsFn, open, weights]);

  // When the runtime reports real weights, the default must be one of them —
  // an id the system doesn't have would be a dishonest "applied" choice.
  useEffect(() => {
    if (weights && weights.length > 0 && !weights.some((w) => w.id === defaultModel)) {
      setDefaultModel(weights[0].id);
    }
  }, [weights, defaultModel]);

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
    const chosenWeight = weights?.find((w) => w.id === defaultModel);
    onComplete({
      workspacePath: workspacePath.trim() || defaultWorkspacePath,
      branch: openedWorkspaceInfo?.branch ?? undefined,
      doctorChecks,
      routingPolicy,
      defaultModel,
      defaultModelLabel: chosenWeight ? `${chosenWeight.name} v${chosenWeight.version}` : defaultModel,
      firstTask: firstTask.trim() || undefined,
    });
    onOpenChange?.(false);
  };

  // Bosun reflects the onboarding workflow itself — never agent execution.
  const companionState: CompanionState =
    step !== 1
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

  const goBack = () => setStep((s) => (Math.max(1, s - 1) as 1 | 2 | 3 | 4));
  const goNext = () => setStep((s) => (Math.min(4, s + 1) as 1 | 2 | 3 | 4));
  const selectedWeight = weights?.find((w) => w.id === defaultModel);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-overlay bg-black/65" />
        <Dialog.Content
          aria-describedby={descId}
          className="fixed start-1/2 top-[10%] z-modal flex w-full max-w-2xl -translate-x-1/2 flex-col overflow-hidden rounded-md border border-border-strong bg-chrome text-fg shadow-modal rtl:translate-x-1/2"
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between gap-3 border-b border-border bg-chrome px-5 py-3.5">
            <div className="flex items-center gap-3">
              <Bosun state={companionState} variant="compact" className="shrink-0" />
              <div>
                <Dialog.Title className="text-sm font-semibold text-fg">
                  {STEP_TITLES[step]!.title}
                </Dialog.Title>
                <Dialog.Description id={descId} className="mt-0.5 text-xs text-fg-muted">
                  {STEP_TITLES[step]!.desc}
                </Dialog.Description>
                <div className="mt-0.5 text-[11px] text-fg-dim" data-testid="onboarding-bosun-state">
                  Bosun · {COMPANION_LABEL[companionState]}
                </div>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-fg-muted">
              {`Step ${step} / 4`}
            </span>
          </div>

          {/* Step 1: Sovereign defaults + runtime verification (doctor) */}
          {step === 1 ? (
            <div className="space-y-3 p-5">
              {/* Card 1: Local Model */}
              <div className="rounded-md border border-border-strong bg-canvas/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    Model
                  </div>
                  <SemanticBadge
                    kind={
                      weights !== null && weights.length > 0
                        ? weights.every((w) => w.simulated)
                          ? "simulated"
                          : "opencore"
                        : "unmeasured"
                    }
                  />
                </div>
                <div className="mt-1 text-sm font-semibold text-fg">
                  {weights === null ? (
                    "Detecting local weights…"
                  ) : weights.length > 0 ? (
                    <>
                      {weights.every((w) => w.simulated) ? "Simulated · " : "Local · "}
                      <code dir="ltr" className="unicode-bidi-isolate font-mono">
                        {weights[0].name} v{weights[0].version}
                      </code>
                    </>
                  ) : (
                    "No local weights detected yet"
                  )}
                </div>
                <p className="mt-1 text-xs text-fg-muted">
                  {weights === null
                    ? "Querying OpenCore on this machine"
                    : weights.length > 0
                      ? weights.every((w) => w.simulated)
                        ? "Simulated weight list — the runtime did not report real weights"
                        : `Runs on this machine via OpenCore · ${weights.length} weight${weights.length === 1 ? "" : "s"}`
                      : "Pull a weight or add a provider under Settings"}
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

                <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-border-strong bg-canvas/70">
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
                  Continue to provider
                </Button>
              </div>
            </div>
          ) : null}

          {/* Step 2: Provider & routing */}
          {step === 2 ? (
            <div className="space-y-4 p-5">
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span className="font-semibold text-fg">Default model</span>
                <select
                  aria-label="Onboarding default model"
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  className="min-h-ctrl-md rounded-sm border border-border-control bg-canvas px-2.5 py-1.5 font-mono text-xs text-fg"
                >
                  {weights && weights.length > 0 ? (
                    <>
                      {weights.some((w) => !w.simulated) ? (
                        <optgroup label="OpenCore weights on this machine">
                          {weights
                            .filter((w) => !w.simulated)
                            .map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} v{w.version}
                              </option>
                            ))}
                        </optgroup>
                      ) : null}
                      {weights.some((w) => w.simulated) || !weights.some((w) => w.id === "keelway-nano:1.5b") ? (
                        <optgroup label="Simulated">
                          {weights
                            .filter((w) => w.simulated)
                            .map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} v{w.version} (Simulated)
                              </option>
                            ))}
                          {!weights.some((w) => w.id === "keelway-nano:1.5b") ? (
                            <option value="keelway-nano:1.5b">keelway-nano:1.5b (Simulated)</option>
                          ) : null}
                        </optgroup>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <option value="keelway-core:7b">keelway-core:7b (Local alias)</option>
                      <option value="keelway-reasoning:14b">keelway-reasoning:14b (Local alias)</option>
                      <option value="keelway-nano:1.5b">keelway-nano:1.5b (Simulated)</option>
                    </>
                  )}
                </select>
              </label>
              {selectedWeight ? (
                selectedWeight.simulated ? (
                  <SemanticBadge kind="simulated" labelOverride="Simulated weights" />
                ) : (
                  <SemanticBadge kind="opencore" labelOverride="OpenCore weight" />
                )
              ) : defaultModel === "keelway-nano:1.5b" ? (
                <SemanticBadge kind="simulated" labelOverride="Simulated weights" />
              ) : (
                <SemanticBadge kind="unmeasured" labelOverride="Local runtime alias — declared" />
              )}

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-fg">Routing policy</legend>
                {(
                  [
                    ["local_first", "Local first", "Prefer local models; cloud may be used as fallback."],
                    ["local_only", "Local only", "Air-gapped — no cloud egress, ever."],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label
                    key={value}
                    className="flex items-start gap-2 rounded-md border border-border bg-canvas/70 p-2.5 text-xs"
                  >
                    <input
                      type="radio"
                      name="onboarding-routing"
                      value={value}
                      checked={routingPolicy === value}
                      onChange={() => setRoutingPolicy(value)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-semibold text-fg">{label}</span>
                      <span className="block text-fg-muted">{hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button size="md" variant="ghost" onClick={goBack}>
                  Back
                </Button>
                <Button size="md" variant="primary" onClick={() => setStep(3)}>
                  Continue to workspace
                </Button>
              </div>
            </div>
          ) : null}

          {/* Step 3: Workspace binding */}
          {step === 3 ? (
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
                      {openedWorkspaceInfo.branch ?? "unreported"}
                    </code>{" "}
                    ({openedWorkspaceInfo.filesCount ?? "unreported"} files)
                  </p>
                ) : null}
                {workspaceError ? (
                  <p role="alert" className="text-xs text-danger">
                    {workspaceError}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button size="md" variant="ghost" onClick={goBack}>
                  Back
                </Button>
                <Button size="md" variant="primary" onClick={() => setStep(4)}>
                  Continue to first task
                </Button>
              </div>
            </div>
          ) : null}

          {/* Step 4: First task objective (optional) */}
          {step === 4 ? (
            <div className="space-y-4 p-5">
              <div className="space-y-1.5">
                <label htmlFor={taskInputId} className="block text-xs font-semibold text-fg">
                  First task objective <span className="font-normal text-fg-muted">(optional)</span>
                </label>
                <textarea
                  id={taskInputId}
                  rows={3}
                  value={firstTask}
                  onChange={(e) => setFirstTask(e.target.value)}
                  placeholder="e.g. Audit the migration runner for race conditions"
                  className="w-full rounded-sm border border-border-control bg-canvas px-3 py-2 text-xs text-fg focus:outline-none"
                />
                <p className="text-xs text-fg-muted">
                  Lands in Runs for review — nothing executes until a person approves the
                  plan, and every step writes a verifiable receipt to Evidence.
                </p>
              </div>

              <ul className="divide-y divide-border rounded-md border border-border-strong bg-canvas/70 font-mono text-[11px] text-fg-muted">
                <li className="p-2.5">model: {defaultModel}</li>
                <li className="p-2.5">routing: {routingPolicy}</li>
                <li className="p-2.5">
                  workspace: {openedWorkspaceInfo?.path ?? (workspacePath.trim() ? `${workspacePath.trim()} (unverified)` : "—")}
                </li>
                <li className="p-2.5">
                  doctor: {doctorChecks.length} checks ·{" "}
                  {doctorChecks.filter((c) => c.status === "failed").length} failed
                </li>
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button size="md" variant="ghost" onClick={goBack}>
                  Back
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
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
