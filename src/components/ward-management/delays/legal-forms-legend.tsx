import { ChevronRight } from "lucide-react";
import { cx } from "@/components/wf";
import { legalFormName, SELECTABLE_LEGAL_FORMS } from "@/components/ward-management/ward-legal-forms";
import styles from "./legal-forms-legend.module.css";

/**
 * Friction item 174 (Josh, 18 Dec 2026): the Legal column's chips ("Form 4A") explained themselves only in a
 * hover tip, which touch and keyboard cannot reach. The form names are said once here, under the table,
 * as a short disclosure a keyboard or a finger can open. The chip's tip stays.
 */
export function LegalFormsLegend({ className }: { className?: string }) {
  return (
    <details className={cx(className, styles.fold)} data-testid="delays-legal-legend">
      <summary>
        <ChevronRight strokeWidth={1.75} size={14} aria-hidden="true" />
        What the legal forms mean
      </summary>
      <ul>
        {SELECTABLE_LEGAL_FORMS.map((form) => (
          <li key={form.code}>{legalFormName(form)}</li>
        ))}
      </ul>
    </details>
  );
}
