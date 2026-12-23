import React, { useId } from "react";
import { Button } from "@/components/ui/Button";

export interface FormFieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

export interface FormFieldProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** Visible label bound to the control via `htmlFor`. */
  label: React.ReactNode;
  /** The control: an element (wired via cloneElement) or a render function
   *  receiving `{ id, "aria-describedby", "aria-invalid", "aria-required" }`. */
  children:
    | React.ReactElement<Record<string, unknown>>
    | ((control: FormFieldControlProps) => React.ReactNode);
  /** Neutral helper copy under the control. */
  hint?: React.ReactNode;
  /** Error copy — switches hint/description wiring to `aria-invalid` + alert. */
  error?: React.ReactNode;
  /** Marks the field required (asterisk + `aria-required` on the control). */
  required?: boolean;
  /** Explicit control id; a stable `useId` id is generated otherwise. */
  id?: string;
}

/**
 * Labelled field wrapper: label + control + hint + error, with
 * `aria-describedby` / `aria-invalid` wired onto the control for you.
 * Wraps existing inputs — it does not restyle the control itself.
 */
export function FormField({
  label,
  children,
  hint,
  error,
  required = false,
  id,
  className = "",
  ...rest
}: FormFieldProps): React.JSX.Element {
  const autoId = useId();
  const fieldId = id ?? `field-${autoId}`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;

  const describedBy = [error != null ? errorId : undefined, hint != null ? hintId : undefined]
    .filter(Boolean)
    .join(" ") || undefined;

  const controlProps: FormFieldControlProps = {
    id: fieldId,
    "aria-describedby": describedBy,
    "aria-invalid": error != null ? true : undefined,
    "aria-required": required ? true : undefined,
  };

  let control: React.ReactNode;
  if (typeof children === "function") {
    control = children(controlProps);
  } else {
    const childProps = children.props as Record<string, unknown>;
    const existingDescribedBy =
      typeof childProps["aria-describedby"] === "string" ? childProps["aria-describedby"] : undefined;
    const mergedDescribedBy = [describedBy, existingDescribedBy].filter(Boolean).join(" ") || undefined;
    control = React.cloneElement(children, {
      ...controlProps,
      "aria-describedby": mergedDescribedBy,
    });
  }

  return (
    <div data-form-field="" className={`space-y-1 ${className}`.trim()} {...rest}>
      <label htmlFor={fieldId} className="block text-xs font-medium text-fg">
        {label}
        {required ? (
          <span aria-hidden="true" className="ms-1 text-danger">
            *
          </span>
        ) : null}
      </label>
      {control}
      {error != null ? (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
      {hint != null && error == null ? (
        <p id={hintId} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface FormSectionProps extends Omit<React.FieldsetHTMLAttributes<HTMLFieldSetElement>, "title"> {
  /** Section heading rendered as the fieldset `<legend>`. */
  title: React.ReactNode;
  /** Muted context line under the legend. */
  description?: React.ReactNode;
  /** Stretch the inner grid to two columns on wide surfaces. */
  columns?: 1 | 2;
}

/** Semantic fieldset grouping: legend + optional description + children. */
export function FormSection({
  title,
  description,
  columns = 1,
  className = "",
  children,
  ...rest
}: FormSectionProps): React.JSX.Element {
  return (
    <fieldset data-form-section="" className={`space-y-1.5 ${className}`.trim()} {...rest}>
      <legend className="text-sm font-semibold text-fg">{title}</legend>
      {description ? <p className="text-xs text-fg-muted">{description}</p> : null}
      <div className={columns === 2 ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>{children}</div>
    </fieldset>
  );
}

export interface FormActionsProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Primary action label (default "Save"). */
  primaryLabel?: string;
  onPrimary?: () => void;
  /** `submit` (default) lets the surrounding `<form>` handle the submit. */
  primaryType?: "button" | "submit";
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  /** Secondary cancel action — rendered only when `onCancel` is provided. */
  cancelLabel?: string;
  onCancel?: () => void;
  /** Optional extra controls rendered between cancel and primary. */
  children?: React.ReactNode;
}

/** Form footer: cancel (ghost) + extra slot + primary, end-aligned. */
export function FormActions({
  primaryLabel = "Save",
  onPrimary,
  primaryType = "submit",
  primaryDisabled = false,
  primaryLoading = false,
  cancelLabel = "Cancel",
  onCancel,
  children,
  className = "",
  ...rest
}: FormActionsProps): React.JSX.Element {
  return (
    <div
      data-form-actions=""
      className={`flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3 ${className}`.trim()}
      {...rest}
    >
      {onCancel ? (
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {cancelLabel}
        </Button>
      ) : null}
      {children}
      <Button
        size="sm"
        variant="primary"
        type={primaryType}
        disabled={primaryDisabled}
        loading={primaryLoading}
        onClick={onPrimary}
      >
        {primaryLabel}
      </Button>
    </div>
  );
}
