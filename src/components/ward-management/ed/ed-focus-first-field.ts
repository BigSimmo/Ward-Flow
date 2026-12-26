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
