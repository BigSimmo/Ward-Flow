"use client";

import { ChevronDown, User } from "lucide-react";
import { Children, cloneElement, isValidElement, type AriaAttributes, type ReactNode } from "react";
import styles from "./ward-referral-drawer.module.css";
import { ErrorSummary, StatusGlyph, type ErrorSummaryItem } from "@/components/wf";

/* The referral slide-out's small form parts, moved unchanged from `ward-referral-drawer.tsx`. */

type FieldChildProps = AriaAttributes & { id?: string; children?: ReactNode; required?: boolean };

/** The red line beside a question that still needs an answer. */
export function InlineError({ children }: { children: ReactNode }) {
  return (
    <p className={styles.fieldError}>
      <StatusGlyph tone="danger" size={9} />
      {children}
    </p>
  );
}

/**
 * A refused step's faults (DA-062). Two or more lead with the counted box; one alone has no box, only a
 * marker that section navigation reads to go straight to that question, where its error shows.
 */
export function StepErrors({ items, action }: { items: readonly ErrorSummaryItem[]; action: string }) {
  if (items.length === 1) return <span hidden data-referral-only-problem={items[0]!.id} />;
  return <ErrorSummary items={items} action={action} />;
}

/** Reach the native control through SelectBox and decorative wrappers. */
function describeControl(
  children: ReactNode,
  id: string,
  required: boolean,
  describedBy: string,
  invalid: boolean,
): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement<FieldChildProps>(child)) return child;
    if (
      typeof child.type === "string" &&
      ["input", "select", "textarea"].includes(child.type) &&
      (!child.props.id || child.props.id === id)
    ) {
      return cloneElement(child, {
        id,
        required: required || child.props.required || undefined,
        "aria-required": required || child.props["aria-required"] || undefined,
        "aria-invalid": invalid || child.props["aria-invalid"] || undefined,
        "aria-describedby":
          [...new Set(`${child.props["aria-describedby"] ?? ""} ${describedBy}`.split(/\s+/).filter(Boolean))].join(
            " ",
          ) || undefined,
      });
    }
    return child.props.children
      ? cloneElement(child, { children: describeControl(child.props.children, id, required, describedBy, invalid) })
      : child;
  });
}

export function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  warning,
  children,
  wide = false,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  /** Advice under the field that never blocks saving (for example, a very long name). */
  warning?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;
  const warningId = warning ? `${htmlFor}-warning` : undefined;
  const describedBy = [hintId, errorId, warningId].filter(Boolean).join(" ");
  return (
    <div className={`${styles.formField} ${wide ? styles.fieldWide : ""}`} data-invalid={error ? true : undefined}>
      <div className={styles.fieldLabelRow}>
        <label htmlFor={htmlFor} className={required ? styles.required : undefined}>
          {label}
        </label>
        {hint ? (
          <span id={hintId} className={styles.fieldHint}>
            {hint}
          </span>
        ) : null}
      </div>
      {describeControl(children, htmlFor, required, describedBy, Boolean(error))}
      {error ? (
        <p id={errorId} className={styles.fieldError}>
          <StatusGlyph tone="danger" size={9} />
          {error}
        </p>
      ) : null}
      {warning ? (
        <p id={warningId} className={styles.fieldError}>
          <StatusGlyph tone="warning" size={9} />
          {warning}
        </p>
      ) : null}
    </div>
  );
}

/** `fullText`: the chosen answer, drawn wrapped behind the select on a phone, where a long name would be cut. */
export function SelectBox({ children, fullText }: { children: React.ReactNode; fullText?: string }) {
  return (
    <span className={styles.selectBox} data-full-text={fullText ? true : undefined}>
      {fullText ? (
        <span className={styles.selectFullText} aria-hidden="true">
          {fullText}
        </span>
      ) : null}
      {children}
      <ChevronDown aria-hidden="true" />
    </span>
  );
}

/** One answer from a short list, as a segmented row. Nothing is chosen until the referrer picks. */
export function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  labels,
  required = false,
  id,
  error,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T | undefined;
  onChange: (value: T) => void;
  labels?: Partial<Record<T, string>>;
  required?: boolean;
  /** Put on the first option, for an error summary link. */
  id?: string;
  error?: string | null;
}) {
  // Spec item 15 (C18, 13 Nov 2026): four or more answers are separate chips across the full row
  // (a one-per-line list on a phone), never equal columns that cut the words.
  const answers = options.length >= 4 ? "chips" : undefined;
  return (
    <fieldset className={styles.radioField} data-answers={answers}>
      <legend className={required ? styles.required : undefined}>{legend}</legend>
      <div className={styles.segmented} data-answers={answers}>
        {options.map((option, index) => (
          <label key={option} data-selected={value === option}>
            <input
              id={index === 0 ? id : undefined}
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {labels?.[option] ?? option}
          </label>
        ))}
      </div>
      {error ? <InlineError>{error}</InlineError> : null}
    </fieldset>
  );
}

export function CardHead({
  icon: Icon,
  title,
  titleId,
  children,
}: {
  icon: typeof User;
  title: string;
  titleId?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={styles.cardHead}>
      <span className={styles.cardIcon} aria-hidden="true">
        <Icon aria-hidden="true" />
      </span>
      <h3 className={styles.cardTitle} id={titleId} tabIndex={-1}>
        {title}
      </h3>
      {children ? <div className={styles.cardHeadAside}>{children}</div> : null}
    </div>
  );
}
