import type React from "react";
import type { RbacRoleId } from "@/lib/platformRuntimeApi";

/** The three console personas from the P4 role matrix. */
export type ConsolePersona = "engineer" | "security-approver" | "infra-operator";

/** Console personas plus the RBAC role sets used by the runtime API and server auth. */
export type RoleBadgeRole = ConsolePersona | RbacRoleId | "auditor" | "phone";

export interface RoleBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  role: RoleBadgeRole;
  labelOverride?: string;
}

interface RoleSpec {
  glyph: string;
  label: string;
  classes: string;
}

const ROLE_SPECS: Record<RoleBadgeRole, RoleSpec> = {
  // Console personas
  engineer: {
    glyph: "◆",
    label: "Engineer",
    classes: "text-accent bg-accent-subtle border-accent/40",
  },
  "security-approver": {
    glyph: "⚿",
    label: "Security approver",
    classes: "text-warning bg-warning-subtle border-warning/45",
  },
  "infra-operator": {
    glyph: "▸",
    label: "Infra operator",
    classes: "text-running bg-running-subtle border-running/40",
  },
  // Server-enforced RBAC roles
  owner: {
    glyph: "●",
    label: "Owner",
    classes: "text-accent bg-accent-subtle border-accent/40",
  },
  admin: {
    glyph: "◈",
    label: "Admin",
    classes: "text-warning bg-warning-subtle border-warning/45",
  },
  builder: {
    glyph: "▣",
    label: "Builder",
    classes: "text-ok bg-ok-subtle border-ok/40",
  },
  operator: {
    glyph: "▸",
    label: "Operator",
    classes: "text-running bg-running-subtle border-running/40",
  },
  viewer: {
    glyph: "○",
    label: "Viewer",
    classes: "text-fg-muted bg-surface-elevated border-border-control/60",
  },
  // Server-auth roles (core/security/rbac.py) not present in the runtime API set
  auditor: {
    glyph: "◇",
    label: "Auditor",
    classes: "text-fg-muted bg-surface-elevated border-border-control/60",
  },
  phone: {
    glyph: "▫",
    label: "Phone",
    classes: "text-fg-muted bg-surface-elevated border-border-control/60",
  },
};

/**
 * Persona/role chip in the SemanticBadge family. Covers the three P4
 * console personas and the existing RBAC role set — a visual identity
 * marker only; authorization is always enforced server-side.
 */
export function RoleBadge({
  role,
  labelOverride,
  className = "",
  ...rest
}: RoleBadgeProps): React.JSX.Element {
  const spec = ROLE_SPECS[role];
  return (
    <span
      data-role={role}
      className={`inline-flex items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono text-badge font-medium whitespace-nowrap select-none ${spec.classes} ${className}`.trim()}
      {...rest}
    >
      <span aria-hidden="true" className="leading-none">
        {spec.glyph}
      </span>
      <span>{labelOverride ?? spec.label}</span>
    </span>
  );
}
