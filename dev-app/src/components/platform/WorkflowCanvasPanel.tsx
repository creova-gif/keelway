import { useMemo, useState } from "react";
import { createKflowDag, type KflowRun } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";

/**
 * Workflow editor canvas (artboard 25.12).
 *
 * Operators lay out a KFlow DAG: goal + per-node role/tool/dependency
 * wiring, rendered as a layer-ordered edge graph (SVG is decorative —
 * aria-hidden) with a fully accessible node list as the semantic
 * equivalent. Client-side validation blocks duplicate ids, missing dep
 * targets, and cycles before submit; the server then persists the DAG
 * durably via POST /v1/kflow/dag and it appears in the live-run roll-up.
 */

export interface WorkflowDraftNode {
  nodeId: string;
  name: string;
  assignedRole: string;
  tool: string;
  dependencies: string[];
}

const NODE_ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;

/** Topological layering: depth = longest dep chain. Returns null on cycle. */
function layerNodes(nodes: WorkflowDraftNode[]): Map<string, number> | null {
  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const visit = (id: string): number | null => {
    if (depth.has(id)) return depth.get(id)!;
    if (visiting.has(id)) return null;
    visiting.add(id);
    let d = 0;
    const node = byId.get(id);
    for (const dep of node?.dependencies ?? []) {
      const dd = visit(dep);
      if (dd === null) return null;
      d = Math.max(d, dd + 1);
    }
    visiting.delete(id);
    depth.set(id, d);
    return d;
  };
  for (const n of nodes) {
    if (visit(n.nodeId) === null) return null;
  }
  return depth;
}

function validateDraft(flowId: string, goal: string, nodes: WorkflowDraftNode[]): string | null {
  if (!flowId.trim()) return "Flow id is required.";
  if (!NODE_ID_RE.test(flowId.trim())) return "Flow id may only contain letters, digits, `_`, `.`, `-` (max 64).";
  if (!goal.trim()) return "A goal is required.";
  if (nodes.length === 0) return "Add at least one node.";
  const ids = new Set<string>();
  for (const n of nodes) {
    if (!NODE_ID_RE.test(n.nodeId)) return `Node id "${n.nodeId}" is invalid.`;
    if (ids.has(n.nodeId)) return `Duplicate node id "${n.nodeId}".`;
    ids.add(n.nodeId);
  }
  for (const n of nodes) {
    for (const dep of n.dependencies) {
      if (!ids.has(dep)) return `Node "${n.nodeId}" depends on unknown node "${dep}".`;
      if (dep === n.nodeId) return `Node "${n.nodeId}" cannot depend on itself.`;
    }
  }
  if (layerNodes(nodes) === null) return "The dependency graph contains a cycle.";
  return null;
}

export interface WorkflowCanvasPanelProps {
  /** Injectable for tests. */
  createDag?: typeof createKflowDag;
  /** Called after a DAG is created so the parent can refresh the live roll-up. */
  onCreated?: (run: KflowRun) => void;
}

export function WorkflowCanvasPanel({ createDag = createKflowDag, onCreated }: WorkflowCanvasPanelProps) {
  const [flowId, setFlowId] = useState("");
  const [goal, setGoal] = useState("");
  const [maxFanout, setMaxFanout] = useState(4);
  const [nodes, setNodes] = useState<WorkflowDraftNode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<KflowRun | null>(null);

  const layers = useMemo(() => layerNodes(nodes), [nodes]);
  const layeredNodes = useMemo(() => {
    if (!layers) return [];
    const byDepth = new Map<number, WorkflowDraftNode[]>();
    for (const n of nodes) {
      const d = layers.get(n.nodeId) ?? 0;
      byDepth.set(d, [...(byDepth.get(d) ?? []), n]);
    }
    return [...byDepth.entries()].sort((a, b) => a[0] - b[0]);
  }, [nodes, layers]);

  const addNode = () => {
    const next = `n${nodes.length + 1}`;
    setNodes((prev) => [...prev, { nodeId: next, name: "", assignedRole: "core_engineer", tool: "bash", dependencies: [] }]);
    setError(null);
  };

  const updateNode = (idx: number, patch: Partial<WorkflowDraftNode>) => {
    setNodes((prev) => prev.map((n, i) => (i === idx ? { ...n, ...patch } : n)));
  };

  const toggleDep = (idx: number, depId: string) => {
    const node = nodes[idx];
    const deps = node.dependencies.includes(depId)
      ? node.dependencies.filter((d) => d !== depId)
      : [...node.dependencies, depId];
    updateNode(idx, { dependencies: deps });
  };

  const removeNode = (idx: number) => {
    const removed = nodes[idx].nodeId;
    setNodes((prev) =>
      prev.filter((_, i) => i !== idx).map((n) => ({ ...n, dependencies: n.dependencies.filter((d) => d !== removed) })),
    );
  };

  const submit = async () => {
    const problem = validateDraft(flowId, goal, nodes);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const run = await createDag({
        flowId: flowId.trim(),
        goal: goal.trim(),
        maxFanout,
        nodes: nodes.map((n) => ({
          nodeId: n.nodeId,
          name: n.name.trim() || n.nodeId,
          assignedRole: n.assignedRole,
          tool: n.tool,
          dependencies: n.dependencies,
        })),
      });
      setCreated(run);
      onCreated?.(run);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "DAG creation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const NODE_W = 150;
  const NODE_H = 44;
  const LAYER_GAP = 60;
  const ROW_GAP = 14;
  const svgWidth = Math.max(1, layeredNodes.length) * (NODE_W + LAYER_GAP);
  const svgHeight = Math.max(1, Math.max(0, ...layeredNodes.map(([, l]) => l.length))) * (NODE_H + ROW_GAP);
  const position = new Map<string, { x: number; y: number }>();
  layeredNodes.forEach(([depth, layer]) => {
    layer.forEach((n, i) => position.set(n.nodeId, { x: depth * (NODE_W + LAYER_GAP), y: i * (NODE_H + ROW_GAP) }));
  });

  return (
    <section aria-label="Workflow editor" className="space-y-3 rounded-xl border border-edge bg-surface-elevated p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-fg">Workflow editor</h3>
        {created ? <SemanticBadge kind="passed" detail={`flow ${created.flowId} registered`} /> : null}
      </div>
      <p className="text-xs text-fg-muted">
        Compose a durable KFlow DAG — the graph renders below; the node list under it is the full accessible
        equivalent. Validation runs before the DAG is registered on the runtime.
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          <span>Flow id</span>
          <input
            type="text"
            aria-label="Flow id"
            value={flowId}
            onChange={(e) => setFlowId(e.target.value)}
            placeholder="ledger-migration"
            className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-fg-muted sm:col-span-2">
          <span>Goal</span>
          <input
            type="text"
            aria-label="Workflow goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="What this workflow accomplishes"
            className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 text-xs text-fg"
          />
        </label>
      </div>
      <label className="flex w-48 flex-col gap-1 text-xs text-fg-muted">
        <span>Max parallel fan-out</span>
        <input
          type="number"
          aria-label="Max fan-out"
          min={1}
          max={16}
          value={maxFanout}
          onChange={(e) => setMaxFanout(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
          className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 text-xs text-fg"
        />
      </label>

      <div className="flex items-center gap-2">
        <Button size="sm" onClick={addNode}>Add node</Button>
        <Button size="sm" variant="primary" disabled={submitting} onClick={() => void submit()}>
          {submitting ? "Registering…" : "Register workflow"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="rounded-md border border-danger bg-danger-subtle px-3 py-2 text-xs text-danger">{error}</p>
      ) : null}

      {nodes.length > 0 && layers ? (
        <div className="overflow-x-auto rounded-lg border border-edge bg-canvas p-2" aria-hidden="true">
          <svg width={svgWidth} height={svgHeight} role="presentation">
            {nodes.flatMap((n) =>
              n.dependencies.map((dep) => {
                const a = position.get(dep);
                const b = position.get(n.nodeId);
                if (!a || !b) return null;
                const x1 = a.x + NODE_W;
                const y1 = a.y + NODE_H / 2;
                const x2 = b.x;
                const y2 = b.y + NODE_H / 2;
                const mx = (x1 + x2) / 2;
                return (
                  <g key={`${dep}-${n.nodeId}`}>
                    <path
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth={1.25}
                      opacity={0.7}
                    />
                    <circle cx={x2 - 3} cy={y2} r={2.5} fill="var(--accent)" />
                  </g>
                );
              }),
            )}
            {nodes.map((n) => {
              const p = position.get(n.nodeId);
              if (!p) return null;
              return (
                <g key={n.nodeId}>
                  <rect x={p.x} y={p.y} width={NODE_W} height={NODE_H} rx={8} fill="var(--surface-elevated)" stroke="var(--edge)" />
                  <text x={p.x + 10} y={p.y + 19} fontSize={11} fill="var(--fg)" fontWeight={600}>
                    {(n.name || n.nodeId).slice(0, 18)}
                  </text>
                  <text x={p.x + 10} y={p.y + 34} fontSize={9} fill="var(--fg-muted)">
                    {n.assignedRole} · {n.tool}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : null}

      {nodes.length > 0 ? (
        <ul className="space-y-2" aria-label="Workflow node list">
          {nodes.map((node, idx) => (
            <li key={`${node.nodeId}-${idx}`} className="rounded-lg border border-edge bg-surface p-3">
              <div className="grid gap-2 sm:grid-cols-4">
                <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
                  <span>Node id</span>
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} id`}
                    value={node.nodeId}
                    onChange={(e) => updateNode(idx, { nodeId: e.target.value.trim() })}
                    className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 font-mono text-xs text-fg"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
                  <span>Name</span>
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} name`}
                    value={node.name}
                    onChange={(e) => updateNode(idx, { name: e.target.value })}
                    placeholder={node.nodeId}
                    className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 text-xs text-fg"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
                  <span>Role</span>
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} role`}
                    value={node.assignedRole}
                    onChange={(e) => updateNode(idx, { assignedRole: e.target.value.trim() })}
                    className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 text-xs text-fg"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
                  <span>Tool</span>
                  <input
                    type="text"
                    aria-label={`Node ${idx + 1} tool`}
                    value={node.tool}
                    onChange={(e) => updateNode(idx, { tool: e.target.value.trim() })}
                    className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 text-xs text-fg"
                  />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <fieldset className="flex flex-wrap items-center gap-2">
                  <legend className="sr-only">Dependencies for node {node.nodeId}</legend>
                  <span className="text-[11px] text-fg-muted">Depends on:</span>
                  {nodes.filter((_, i) => i !== idx).length === 0 ? (
                    <span className="text-[11px] text-fg-muted">no other nodes</span>
                  ) : (
                    nodes
                      .filter((_, i) => i !== idx)
                      .map((other) => (
                        <label key={other.nodeId} className="flex items-center gap-1 text-[11px] text-fg">
                          <input
                            type="checkbox"
                            checked={node.dependencies.includes(other.nodeId)}
                            onChange={() => toggleDep(idx, other.nodeId)}
                          />
                          {other.name || other.nodeId}
                        </label>
                      ))
                  )}
                </fieldset>
                <button
                  type="button"
                  className="ml-auto text-[11px] text-danger underline"
                  onClick={() => removeNode(idx)}
                >
                  Remove node
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-edge bg-surface p-3 text-xs text-fg-muted">
          No nodes yet — add a node to start composing the workflow.
        </p>
      )}
    </section>
  );
}
