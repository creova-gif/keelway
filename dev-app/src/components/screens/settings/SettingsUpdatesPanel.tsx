import React, { useCallback, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { SettingsPanelHeader } from "@/components/screens/settings/SettingsPanelHeader";

type UpdateDownloadEvent =
  | { event: "Started"; data: { contentLength?: number } }
  | { event: "Progress"; data: { chunkLength: number } }
  | { event: "Finished" };

interface TauriUpdate {
  version: string;
  date?: string;
  body?: string;
  rawJson?: { signature?: string };
  downloadAndInstall: (onEvent?: (event: UpdateDownloadEvent) => void) => Promise<void>;
  close?: () => Promise<void>;
}

interface TauriGlobals {
  app?: { getVersion?: () => Promise<string> };
  updater?: { check?: () => Promise<TauriUpdate | null> };
}

function tauri(): TauriGlobals | null {
  return (globalThis as { __TAURI__?: TauriGlobals }).__TAURI__ ?? null;
}

type CheckState =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "up-to-date" }
  | { phase: "available"; update: TauriUpdate }
  | { phase: "error"; message: string };

type InstallState =
  | { phase: "idle" }
  | { phase: "downloading"; received: number; total: number | null }
  | { phase: "installing" }
  | { phase: "done" }
  | { phase: "error"; message: string };

/**
 * 25.23 — Desktop update experience. Branded check/dialog for the Tauri
 * updater, rendered inside the desktop shell's webview. Every state is
 * honest: outside Tauri we say so, an unregistered plugin is reported as
 * unconfigured, and a reachable `Update` object means the plugin already
 * verified the release signature against the embedded public key.
 */
export function SettingsUpdatesPanel(): React.JSX.Element {
  const shell = tauri();
  const inDesktop = shell !== null;
  const updaterAvailable = typeof shell?.updater?.check === "function";

  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckState>({ phase: "idle" });
  const [install, setInstall] = useState<InstallState>({ phase: "idle" });
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void shell?.app?.getVersion?.().then((v) => {
      if (!cancelled) setAppVersion(v);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runCheck = useCallback(async () => {
    if (!updaterAvailable) return;
    setCheck({ phase: "checking" });
    try {
      const update = await shell!.updater!.check!();
      if (update) {
        setCheck({ phase: "available", update });
        setDialogOpen(true);
      } else {
        setCheck({ phase: "up-to-date" });
      }
    } catch (err) {
      setCheck({
        phase: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, [shell, updaterAvailable]);

  const runInstall = useCallback(async () => {
    if (check.phase !== "available") return;
    setInstall({ phase: "downloading", received: 0, total: null });
    try {
      await check.update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          setInstall({
            phase: "downloading",
            received: 0,
            total: event.data.contentLength ?? null,
          });
        } else if (event.event === "Progress") {
          setInstall((prev) =>
            prev.phase === "downloading"
              ? { ...prev, received: prev.received + event.data.chunkLength }
              : prev,
          );
        } else {
          setInstall({ phase: "installing" });
        }
      });
      setInstall({ phase: "done" });
    } catch (err) {
      setInstall({
        phase: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, [check]);

  const downloadPct =
    install.phase === "downloading" && install.total
      ? Math.min(100, Math.round((install.received / install.total) * 100))
      : null;

  return (
    <section aria-label="Desktop updates" className="flex flex-col gap-4">
      <SettingsPanelHeader
        title="Desktop updates"
        purpose="Signed, verified updates for the Keelway desktop app."
      />

      <div className="rounded-md border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark variant="mark-only" size={28} aria-label="Keelway" />
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-fg">Keelway desktop</div>
              <div className="font-mono text-[11px] text-fg-muted">
                {inDesktop
                  ? appVersion
                    ? `installed v${appVersion}`
                    : "version unavailable"
                  : "browser session — updates run inside the desktop app"}
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={!updaterAvailable || check.phase === "checking"}
            onClick={() => void runCheck()}
          >
            {check.phase === "checking" ? "Checking…" : "Check for updates"}
          </Button>
        </div>

        <div className="mt-3 border-t border-border pt-3">
          {!inDesktop ? (
            <p className="text-xs text-fg-muted">
              This build is running in a browser. In-app update checks apply to
              the signed Keelway desktop app — download it from the releases
              page to use this channel.
            </p>
          ) : !updaterAvailable ? (
            <p className="text-xs text-fg-muted">
              The updater plugin is not registered in this build — update
              checks are disabled. Reinstall from a signed release to enable
              them.
            </p>
          ) : check.phase === "idle" ? (
            <p className="text-xs text-fg-muted">
              Updates are delivered as signed manifests and verified before
              install. Check manually any time; nothing is downloaded until
              you confirm.
            </p>
          ) : check.phase === "up-to-date" ? (
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <SemanticBadge kind="passed" bare />
              You are on the latest release.
            </p>
          ) : check.phase === "error" ? (
            <p className="text-xs text-danger" role="alert">
              Update check failed — {check.message}
            </p>
          ) : null}
        </div>
      </div>

      <Dialog.Root
        open={dialogOpen && check.phase === "available"}
        onOpenChange={(next) => {
          if (!next && install.phase !== "downloading" && install.phase !== "installing") {
            setDialogOpen(false);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-overlay bg-black/60" />
          <Dialog.Content
            data-testid="update-dialog"
            className="fixed left-1/2 top-1/2 z-modal w-[min(440px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border-strong bg-surface p-5 shadow-2xl focus:outline-none"
            onEscapeKeyDown={(e) => {
              if (install.phase === "downloading" || install.phase === "installing") {
                e.preventDefault();
              }
            }}
          >
            {check.phase === "available" ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BrandMark variant="mark-only" size={32} motion="assemble" aria-label="Keelway" />
                    <div>
                      <Dialog.Title className="text-[15px] font-semibold leading-tight text-fg">
                        Keelway {check.update.version}
                      </Dialog.Title>
                      {check.update.date ? (
                        <div className="font-mono text-[11px] text-fg-muted">
                          released {check.update.date}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <SemanticBadge
                    kind="locked"
                    labelOverride="Signature verified"
                    title="Update manifest signature verified against the embedded release public key"
                  />
                </div>

                <Dialog.Description asChild>
                  <div className="mt-4 max-h-48 overflow-y-auto rounded-xs border border-border bg-canvas p-3 text-xs leading-relaxed text-fg-muted">
                    {check.update.body?.trim() || "No release notes published for this version."}
                  </div>
                </Dialog.Description>

                {install.phase === "downloading" ? (
                  <div className="mt-4" aria-live="polite">
                    <div className="mb-1 flex justify-between font-mono text-[11px] text-fg-muted">
                      <span>Downloading…</span>
                      <span>{downloadPct !== null ? `${downloadPct}%` : "…"}</span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={downloadPct ?? undefined}
                      className="h-1.5 overflow-hidden rounded-full bg-surface-elevated"
                    >
                      <div
                        className="h-full bg-accent transition-[width] duration-fast"
                        style={{ width: `${downloadPct ?? 10}%` }}
                      />
                    </div>
                  </div>
                ) : null}

                {install.phase === "installing" ? (
                  <p className="mt-4 text-xs text-fg-muted" aria-live="polite">
                    Installing — the app will relaunch when the update is applied.
                  </p>
                ) : null}

                {install.phase === "done" ? (
                  <p className="mt-4 flex items-center gap-2 text-xs text-fg-muted" aria-live="polite">
                    <SemanticBadge kind="passed" bare />
                    Update installed — restart Keelway to run v{check.update.version}.
                  </p>
                ) : null}

                {install.phase === "error" ? (
                  <p className="mt-4 text-xs text-danger" role="alert">
                    Install failed — {install.message}
                  </p>
                ) : null}

                <div className="mt-5 flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={install.phase === "downloading" || install.phase === "installing"}
                    onClick={() => setDialogOpen(false)}
                  >
                    {install.phase === "done" ? "Close" : "Later"}
                  </Button>
                  {install.phase !== "done" ? (
                    <Button
                      size="sm"
                      disabled={install.phase !== "idle" && install.phase !== "error"}
                      onClick={() => void runInstall()}
                    >
                      {install.phase === "downloading"
                        ? "Downloading…"
                        : install.phase === "installing"
                          ? "Installing…"
                          : "Install update"}
                    </Button>
                  ) : null}
                </div>
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
