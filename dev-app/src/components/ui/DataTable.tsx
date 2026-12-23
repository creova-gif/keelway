import React from "react";
import { Button } from "@/components/ui/Button";

export interface DataTableColumn<T> {
  /** Field on `T` rendered when `render` is absent; also the React key for the column. */
  key: keyof T & string;
  header: React.ReactNode;
  /** Cell/header text alignment (default "left"). */
  align?: "left" | "center" | "right";
  /** Render the cell in JetBrains Mono tabular style. */
  mono?: boolean;
  /** CSS width applied to the column header (e.g. "8rem", "30%"). */
  width?: string;
  /** Custom cell renderer — receives the full row. */
  render?: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> extends React.HTMLAttributes<HTMLDivElement> {
  columns: ReadonlyArray<DataTableColumn<T>>;
  rows: ReadonlyArray<T>;
  /** Row field holding a unique id, or a function returning one. */
  rowKey: (keyof T & string) | ((row: T) => React.Key);
  /** `<caption>` text — accessible table name, visually hidden by default. */
  caption?: string;
  onRowClick?: (row: T) => void;
  /** Skeleton-row loading state (static `.kw-skeleton` blocks, never shimmer). */
  loading?: boolean;
  /** Number of skeleton rows while `loading` (default 5). */
  loadingRows?: number;
  /** Content for the no-rows state — pass an `<EmptyState>`/copy; falls back to a plain line. */
  empty?: React.ReactNode;
  /** Failure copy shown in an `role="alert"` banner row in place of data. */
  failed?: React.ReactNode;
  /** Renders a Retry button inside the failed banner. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Keep the header visible while the body scrolls. */
  stickyHeader?: boolean;
  /** Dense mono presentation for execution data (tape rows, receipts, ledger lines). */
  dense?: boolean;
  /** `aria-label` for the table when no visible caption is provided. */
  ariaLabel?: string;
}

const ALIGN_CLASSES = { left: "text-start", center: "text-center", right: "text-end" } as const;

function cellContent<T>(row: T, col: DataTableColumn<T>): React.ReactNode {
  if (col.render) return col.render(row);
  const value = row[col.key] as unknown;
  return value == null ? "" : (value as React.ReactNode);
}

/**
 * Typed data table: column defs + rows + a row-key accessor. All render
 * states are props-driven — `failed` (alert banner + retry slot) beats
 * `loading` (skeleton rows) beats `empty` beats data. `dense` switches the
 * body to the mono execution-data presentation.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  onRowClick,
  loading = false,
  loadingRows = 5,
  empty,
  failed,
  onRetry,
  retryLabel = "Retry",
  stickyHeader = false,
  dense = false,
  ariaLabel,
  className = "",
  ...rest
}: DataTableProps<T>): React.JSX.Element {
  const span = Math.max(columns.length, 1);

  const resolveRowKey = (row: T, index: number): React.Key =>
    typeof rowKey === "function" ? rowKey(row) : ((row[rowKey] as React.Key) ?? index);

  const onRowKeyDown = (event: React.KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (!onRowClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <div
      data-datatable=""
      data-state={failed != null ? "failed" : loading ? "loading" : rows.length === 0 ? "empty" : "ready"}
      className={`overflow-auto ${className}`.trim()}
      {...rest}
    >
      <table aria-label={ariaLabel} aria-busy={loading || undefined} className="w-full border-collapse text-ui">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                style={col.width ? { width: col.width } : undefined}
                className={`border-b border-border-strong bg-chrome px-3 py-2 font-medium text-fg-muted ${
                  dense ? "font-mono text-[11px] uppercase tracking-[0.08em]" : "text-[11px]"
                } ${ALIGN_CLASSES[col.align ?? "left"]} ${stickyHeader ? "sticky top-0 z-sticky" : ""}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {failed != null ? (
            <tr>
              <td colSpan={span} className="px-0 py-3">
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-danger/50 bg-danger-subtle px-3 py-2.5 text-xs text-fg"
                >
                  <span>{failed}</span>
                  {onRetry ? (
                    <Button size="sm" variant="secondary" onClick={onRetry}>
                      {retryLabel}
                    </Button>
                  ) : null}
                </div>
              </td>
            </tr>
          ) : loading ? (
            Array.from({ length: loadingRows }, (_, i) => (
              <tr key={`skeleton-${i}`} data-skeleton-row="">
                {columns.map((col) => (
                  <td key={col.key} aria-hidden="true" className={`border-b border-border ${dense ? "px-2 py-1.5" : "px-3 py-2"}`}>
                    <span className="kw-skeleton block h-3.5 w-3/4" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={span}>
                {empty ?? (
                  <p role="status" className="py-8 text-center text-xs text-fg-muted">
                    No rows to display.
                  </p>
                )}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => {
              const clickable = Boolean(onRowClick);
              return (
                <tr
                  key={resolveRowKey(row, index)}
                  tabIndex={clickable ? 0 : undefined}
                  onClick={clickable ? () => onRowClick?.(row) : undefined}
                  onKeyDown={clickable ? (e) => onRowKeyDown(e, row) : undefined}
                  className={`border-b border-border ${clickable ? "cursor-pointer hover:bg-surface focus-visible:bg-surface" : ""}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`${dense ? "px-2 py-1.5 font-mono text-xs" : "px-3 py-2"} text-fg ${
                        col.mono ? "font-mono tabular-nums" : ""
                      } ${ALIGN_CLASSES[col.align ?? "left"]}`}
                    >
                      {cellContent(row, col)}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
