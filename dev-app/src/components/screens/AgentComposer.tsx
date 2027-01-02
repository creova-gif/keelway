import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { fetchCodebaseSymbols, fetchOpenCoreWeights } from "@/lib/api";
import type { CodeSymbolItem, OpenCoreWeightItem, RoutingExplainResult } from "@/lib/types";

export interface SlashSkillOption {
  name: string;
  description: string;
}

export const DEFAULT_SLASH_SKILLS: SlashSkillOption[] = [
  { name: "/office-hours", description: "Reframe product scope before writing code" },
  { name: "/review", description: "Pre-landing PR safety & gate integrity review" },
  { name: "/qa", description: "Surface-aware browser, API, and CLI verification" },
  { name: "/investigate", description: "Systematic root-cause debugging" },
  { name: "/ship", description: "Run tests, audit Record chain, and prepare PR" },
];

/** Last routing simulation for the composer — populated before a run launches, never after. */
export type ComposerPreflight =
  | { status: "simulated"; result: RoutingExplainResult }
  | { status: "unavailable" };

export function routeLabel(result: RoutingExplainResult): string {
  if (result.decision === "blocked_fail_closed") return "blocked — fail-closed";
  if (result.dataBoundary === "external_vendor_api") return `cloud (${result.provider})`;
  return result.dataBoundary === "sovereign_vpc" ? "local (sovereign vpc)" : "local (sovereign)";
}

export interface AgentComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmitPrompt: () => void;
  runtimeReachable: boolean;
  busy?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  slashSkills?: SlashSkillOption[];
  activeModelLabel?: string;
  onSelectActiveModel?: (modelId: string, modelLabel: string) => void;
  preflight?: ComposerPreflight | null;
  fetchSymbolsFn?: () => Promise<CodeSymbolItem[]>;
  fetchModelsFn?: () => Promise<OpenCoreWeightItem[]>;
}

export function AgentComposer({
  value,
  onChange,
  onSubmitPrompt,
  runtimeReachable,
  busy = false,
  textareaRef,
  slashSkills = DEFAULT_SLASH_SKILLS,
  activeModelLabel,
  onSelectActiveModel,
  preflight = null,
  fetchSymbolsFn = fetchCodebaseSymbols,
  fetchModelsFn = fetchOpenCoreWeights,
}: AgentComposerProps): React.JSX.Element {
  const composerId = useId();
  const listboxId = useId();
  const symbolsListboxId = useId();

  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedForValue, setDismissedForValue] = useState<string | null>(null);
  const [symbols, setSymbols] = useState<CodeSymbolItem[] | null>(null);
  const [models, setModels] = useState<OpenCoreWeightItem[] | null>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelActiveIndex, setModelActiveIndex] = useState(0);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const modelListRef = useRef<HTMLUListElement>(null);
  const modelTriggerRef = useRef<HTMLButtonElement>(null);

  // The active trigger token is the @ or / token that ends at the caret —
  // not the whole draft — so mentions work mid-message (e.g. "fix this @foo").
  const triggerToken = useMemo(() => {
    const caret = textareaRef?.current?.selectionStart ?? value.length;
    const beforeCaret = value.slice(0, caret);
    const match = /(?:^|\s)([@/])([^\s]*)$/.exec(beforeCaret);
    if (!match) return null;
    const start = beforeCaret.length - match[2].length - 1;
    return { trigger: match[1]!, query: match[2]!, start, end: caret };
    // textareaRef is stable; recompute keyed on value/caret edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, textareaRef]);

  const slashQuery = useMemo(
    () => (triggerToken?.trigger === "/" ? triggerToken.query.toLowerCase() : null),
    [triggerToken],
  );

  const symbolQuery = useMemo(
    () => (triggerToken?.trigger === "@" ? triggerToken.query.toLowerCase() : null),
    [triggerToken],
  );

  const filteredSkills = useMemo(() => {
    if (slashQuery === null) return [];
    if (slashQuery.length === 0) return slashSkills;
    return slashSkills.filter(
      (item) =>
        item.name.slice(1).toLowerCase().includes(slashQuery) ||
        item.description.toLowerCase().includes(slashQuery),
    );
  }, [slashQuery, slashSkills]);

  const filteredSymbols = useMemo(() => {
    if (symbolQuery === null || !symbols) return [];
    const pool = symbolQuery.length === 0
      ? symbols
      : symbols.filter(
          (item) =>
            item.name.toLowerCase().includes(symbolQuery) ||
            item.path.toLowerCase().includes(symbolQuery),
        );
    return pool.slice(0, 8);
  }, [symbolQuery, symbols]);

  const isSlashMenuOpen =
    slashQuery !== null && dismissedForValue !== value && filteredSkills.length > 0;
  const isSymbolMenuOpen =
    symbolQuery !== null && dismissedForValue !== value && filteredSymbols.length > 0;
  const safeActiveIndex =
    filteredSkills.length > 0 ? Math.min(activeIndex, filteredSkills.length - 1) : 0;
  const safeSymbolIndex =
    filteredSymbols.length > 0 ? Math.min(activeIndex, filteredSymbols.length - 1) : 0;

  useEffect(() => {
    if (symbolQuery === null || symbols !== null) return;
    let mounted = true;
    fetchSymbolsFn()
      .then((items) => {
        if (mounted) setSymbols(items);
      })
      .catch(() => {
        if (mounted) setSymbols([]);
      });
    return () => {
      mounted = false;
    };
  }, [symbolQuery, symbols, fetchSymbolsFn]);

  useEffect(() => {
    if (!modelMenuOpen || models !== null) return;
    let mounted = true;
    fetchModelsFn()
      .then((items) => {
        if (mounted) setModels(items);
      })
      .catch(() => {
        if (mounted) setModels([]);
      });
    return () => {
      mounted = false;
    };
  }, [modelMenuOpen, models, fetchModelsFn]);

  // Model menu: Escape + outside-click close, focus returns to the trigger.
  useEffect(() => {
    if (!modelMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (modelMenuRef.current && event.target instanceof Node && !modelMenuRef.current.contains(event.target)) {
        setModelMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setModelMenuOpen(false);
        modelTriggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    if (!modelMenuOpen) return;
    setModelActiveIndex(0);
    requestAnimationFrame(() => modelListRef.current?.focus());
  }, [modelMenuOpen]);

  const modelListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (!models || models.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setModelActiveIndex((prev) => (prev + 1) % models.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setModelActiveIndex((prev) => (prev - 1 + models.length) % models.length);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const chosen = models[Math.min(modelActiveIndex, models.length - 1)];
      if (chosen && onSelectActiveModel) {
        onSelectActiveModel(chosen.id, `${chosen.name} v${chosen.version}`);
        setModelMenuOpen(false);
        modelTriggerRef.current?.focus();
      }
    }
  };

  const insertTrigger = (trigger: string) => {
    const el = textareaRef?.current;
    if (!el) {
      onChange(trigger);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const next = value.slice(0, start) + trigger + value.slice(end);
    onChange(next);
    const focusedAtCall = document.activeElement;
    requestAnimationFrame(() => {
      // Focus may have moved on purpose before this frame ran (another
      // surface mounted, a different field was clicked) — never steal it back.
      if (document.activeElement !== focusedAtCall) return;
      el.focus();
      el.setSelectionRange(start + trigger.length, start + trigger.length);
    });
  };

  // Splice a completion into the token range instead of overwriting the
  // draft — preserves text before and after the caret.
  const spliceToken = (completion: string) => {
    const el = textareaRef?.current;
    const caret = el?.selectionStart ?? value.length;
    const beforeCaret = value.slice(0, caret);
    const match = /(?:^|\s)([@/])([^\s]*)$/.exec(beforeCaret);
    const start = match ? beforeCaret.length - match[2].length - 1 : caret;
    const next = value.slice(0, start) + completion + " " + value.slice(caret);
    onChange(next);
    // Close the menu on this completed value — the DOM caret still sits inside
    // the old token until the rAF below runs, which would re-match the trigger.
    setDismissedForValue(next);
    const focusedAtCall = document.activeElement;
    requestAnimationFrame(() => {
      // Focus may have moved on purpose before this frame ran (another
      // surface mounted, a different field was clicked) — never steal it back.
      if (document.activeElement !== focusedAtCall) return;
      el?.focus();
      const pos = start + completion.length + 1;
      el?.setSelectionRange(pos, pos);
    });
    setActiveIndex(0);
  };

  const insertSlashSkill = (skillName: string) => {
    spliceToken(skillName);
  };

  const insertSymbol = (item: CodeSymbolItem) => {
    spliceToken(`@${item.path}`);
  };

  const isSendSoftDisabled = !runtimeReachable || busy || value.trim().length === 0;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (!isSendSoftDisabled) onSubmitPrompt();
      return;
    }

    if (isSymbolMenuOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filteredSymbols.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filteredSymbols.length) % filteredSymbols.length);
      } else if (
        event.key === "Enter" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey
      ) {
        event.preventDefault();
        event.stopPropagation();
        const chosen = filteredSymbols[safeSymbolIndex];
        if (chosen) insertSymbol(chosen);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setDismissedForValue(value);
      }
      return;
    }

    if (!isSlashMenuOpen) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredSkills.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredSkills.length) % filteredSkills.length);
    } else if (
      event.key === "Enter" &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      const chosen = filteredSkills[safeActiveIndex];
      if (chosen) insertSlashSkill(chosen.name);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDismissedForValue(value);
    }
  };

  return (
    <div className="relative mt-4 rounded-md border border-border-strong bg-surface p-3">
      {isSlashMenuOpen ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Slash skills"
          className="mb-2 max-h-44 overflow-y-auto rounded-sm border border-border-strong bg-surface-elevated p-1 shadow-popover"
        >
          {filteredSkills.map((skill, idx) => {
            const isSelected = idx === safeActiveIndex;
            return (
              <li
                key={skill.name}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertSlashSkill(skill.name)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xs px-2.5 py-1.5 text-xs ${
                  isSelected
                    ? "bg-accent-subtle text-accent"
                    : "text-fg hover:bg-surface"
                }`}
              >
                <code dir="ltr" className="unicode-bidi-isolate font-mono font-semibold">
                  {skill.name}
                </code>
                <span className="truncate text-[11px] text-fg-muted">{skill.description}</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {isSymbolMenuOpen ? (
        <ul
          id={symbolsListboxId}
          role="listbox"
          aria-label="Files and symbols"
          className="mb-2 max-h-44 overflow-y-auto rounded-sm border border-border-strong bg-surface-elevated p-1 shadow-popover"
        >
          {filteredSymbols.map((item, idx) => {
            const isSelected = idx === safeSymbolIndex;
            return (
              <li
                key={`${item.path}:${item.name}`}
                id={`${symbolsListboxId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertSymbol(item)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xs px-2.5 py-1.5 text-xs ${
                  isSelected
                    ? "bg-accent-subtle text-accent"
                    : "text-fg hover:bg-surface"
                }`}
              >
                <code dir="ltr" className="unicode-bidi-isolate font-mono font-semibold">
                  {item.name}
                </code>
                <span className="truncate text-[11px] text-fg-muted">{item.kind} · {item.path}</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      <label htmlFor={composerId} className="mb-1.5 block text-xs font-medium text-fg-muted">
        Ask agent or follow up in workspace
      </label>
      <textarea
        id={composerId}
        ref={textareaRef}
        rows={2}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setActiveIndex(0);
          if (dismissedForValue !== null) setDismissedForValue(null);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Message the session…"
        className="w-full resize-y rounded-sm border border-border-control bg-canvas px-2.5 py-1.5 text-ui text-fg placeholder:text-fg-muted"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => insertTrigger("@")}
            className="rounded-sm border border-border-strong px-2 py-1 font-mono text-[11px] font-semibold text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            @ file / symbol
          </button>
          <button
            type="button"
            onClick={() => insertTrigger("/")}
            className="rounded-sm border border-border-strong px-2 py-1 font-mono text-[11px] font-semibold text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            / command
          </button>
          <span className="ms-1 text-[11px] text-fg-muted">
            ⌘↵ sends prompt only · never approves pending P-10 gates
          </span>
        </div>
        <div className="flex items-center gap-2">
          {activeModelLabel ? (
            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                ref={modelTriggerRef}
                onClick={() => setModelMenuOpen((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" && onSelectActiveModel) {
                    e.preventDefault();
                    setModelMenuOpen(true);
                  }
                }}
                disabled={!onSelectActiveModel}
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                className="font-mono text-[11px] text-fg-muted hover:text-fg disabled:cursor-default"
              >
                {activeModelLabel} <span className="text-fg-muted">Model ▾</span>
              </button>
              {modelMenuOpen && onSelectActiveModel ? (
                <ul
                  ref={modelListRef}
                  role="listbox"
                  aria-label="Model"
                  aria-activedescendant={models && models.length > 0 ? `${listboxId}-model-${Math.min(modelActiveIndex, models.length - 1)}` : undefined}
                  tabIndex={-1}
                  onKeyDown={modelListKeyDown}
                  className="absolute bottom-full end-0 z-popover mb-1 max-h-44 w-56 overflow-y-auto rounded-sm border border-border-strong bg-surface-elevated p-1 shadow-popover focus:outline-none"
                >
                  {models === null ? (
                    <li className="px-2.5 py-1.5 text-[11px] text-fg-muted">Loading weights…</li>
                  ) : models.length === 0 ? (
                    <li className="px-2.5 py-1.5 text-[11px] text-fg-muted">
                      No weights listed — model picker unavailable.
                    </li>
                  ) : (
                    models.map((w, wi) => (
                      <li
                        key={w.id}
                        id={`${listboxId}-model-${wi}`}
                        role="option"
                        aria-selected={`${w.name} v${w.version}` === activeModelLabel}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onSelectActiveModel(w.id, `${w.name} v${w.version}`);
                          setModelMenuOpen(false);
                          modelTriggerRef.current?.focus();
                        }}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xs px-2.5 py-1.5 text-xs text-fg hover:bg-surface ${
                          wi === modelActiveIndex ? "ring-1 ring-accent" : ""
                        }`}
                      >
                        <span className="font-mono font-semibold">{w.name} v{w.version}</span>
                        <span className="text-[11px] text-fg-muted">{w.status}</span>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
          ) : null}
          <Button
            size="sm"
            variant="primary"
            shortcutHint="⌘↵"
            aria-disabled={isSendSoftDisabled ? "true" : undefined}
            title={
              !runtimeReachable
                ? "Runtime unreachable — nothing will be sent"
                : busy
                  ? "Run in progress — wait for it to settle"
                  : value.trim().length === 0
                    ? "Type a message to send"
                    : undefined
            }
            onClick={() => {
              if (!isSendSoftDisabled) onSubmitPrompt();
            }}
          >
            Send
          </Button>
        </div>
      </div>

      {preflight && value.trim().length === 0 ? (
        <div className="mt-3 rounded-sm border border-border bg-canvas px-3 py-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-fg">Pre-flight strip</span>
            <span className="font-mono text-[11px] text-fg-muted">simulated, zero tokens</span>
          </div>
          {preflight.status === "simulated" ? (
            <p className="mt-1 font-mono text-[11px] text-fg-muted">
              Route: {routeLabel(preflight.result)} · {preflight.result.selectedModel} ·{" "}
              {preflight.result.estimatedCostUsd != null && preflight.result.estimatedLatencyMs != null
                ? `est. $${preflight.result.estimatedCostUsd.toFixed(2)} / ~${preflight.result.estimatedLatencyMs}ms`
                : "cost/latency unreported"}
              {preflight.result.decision === "blocked_fail_closed" && preflight.result.blockedReason
                ? ` — ${preflight.result.blockedReason}`
                : ""}
            </p>
          ) : (
            <p className="mt-1 font-mono text-[11px] text-fg-muted">
              Routing simulation unavailable — the run still starts; no estimates shown.
            </p>
          )}
          <p className="mt-1 text-[11px] text-fg-muted">
            Estimates are labeled estimates. If routing can&apos;t be simulated, the strip says so —
            never guesses.
          </p>
        </div>
      ) : null}
    </div>
  );
}
