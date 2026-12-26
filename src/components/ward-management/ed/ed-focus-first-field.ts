import { isPhoneWidth } from "@/components/ward-management/ward-phone-width";

/** Puts focus on an opened row form's first field, except on a phone, where it would open the keyboard. */
export function focusFirstField(form: HTMLElement | null) {
  if (!form || isPhoneWidth()) return;
  // #1418: a list picker's trigger is a `button role="combobox"`; it counts as a field, in document order.
  form
    .querySelector<HTMLElement>(
      'input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea, button[role="combobox"]:not(:disabled)',
    )
    ?.focus();
}

/**
 * NEW-10: the Form 1A box opens part way down a long sheet, so it is brought into view. A phone
 * focuses the box itself, not a field, so the keyboard does not rise over it.
 */
export function showOpenedForm(form: HTMLElement | null) {
  if (!form) return;
  form.scrollIntoView?.({ block: "center" });
  if (isPhoneWidth()) form.focus({ preventScroll: true });
  else focusFirstField(form);
}
