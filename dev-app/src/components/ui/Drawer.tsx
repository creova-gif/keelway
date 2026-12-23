import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/Button";

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Drawer heading — becomes the dialog's accessible name via Dialog.Title. */
  title: React.ReactNode;
  /** Optional subline under the title (Dialog.Description). */
  description?: React.ReactNode;
  /** CSS width of the panel (default: the shell inspector column, 360px). */
  width?: string;
  /** Explicit accessible name — use only when `title` is not text-bearing. */
  ariaLabel?: string;
  /** Sticky footer slot (actions, receipts, meta). */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Right-side inspector panel on @radix-ui/react-dialog: overlay + Escape +
 * outside-close, focus trap, and labelled chrome for free. Fades in per the
 * Maritime Instrument motion contract (`kw-fade-in`, never scale/slide).
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  width,
  ariaLabel,
  footer,
  children,
}: DrawerProps): React.JSX.Element {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="kw-fade-in fixed inset-0 z-overlay bg-black/60" />
        <Dialog.Content
          aria-label={ariaLabel}
          {...(description == null ? { "aria-describedby": undefined } : {})}
          className="kw-fade-in fixed inset-y-0 end-0 z-modal flex flex-col border-s border-border-strong bg-surface text-fg shadow-modal"
          style={{ width: width ?? "var(--shell-inspector-w)", maxWidth: "92vw" }}
        >
          <div className="flex items-start justify-between gap-3 border-b border-border bg-chrome px-4 py-3">
            <div className="min-w-0">
              <Dialog.Title className="text-sm font-semibold text-fg">{title}</Dialog.Title>
              {description != null ? (
                <Dialog.Description className="mt-0.5 text-xs text-fg-muted">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close asChild>
              <Button size="sm" variant="ghost" aria-label="Close drawer" className="shrink-0">
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                >
                  <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                </svg>
              </Button>
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>

          {footer ? <div className="shrink-0 border-t border-border px-4 py-3">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
