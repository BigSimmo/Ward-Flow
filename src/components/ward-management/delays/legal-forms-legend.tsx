import { legalFormName, SELECTABLE_LEGAL_FORMS } from "@/components/ward-management/ward-legal-forms";

/**
 * Friction item 174 (Josh, 18 Dec 2026): the Legal column's chips ("Form 4A") explained themselves only in a
 * hover tip, which touch and keyboard cannot reach. The form names are said once here, under the table,
 * as a short disclosure a keyboard or a finger can open. The chip's tip stays.
 */
export function LegalFormsLegend({ className }: { className?: string }) {
  return (
    <details className={className} data-testid="delays-legal-legend">
      <summary>What the legal forms mean</summary>
      <ul>
        {SELECTABLE_LEGAL_FORMS.map((form) => (
          <li key={form.code}>{legalFormName(form)}</li>
        ))}
      </ul>
    </details>
  );
}
