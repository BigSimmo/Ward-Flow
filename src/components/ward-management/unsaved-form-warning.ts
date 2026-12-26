/**
 * FR-24: the browser's own "Leave site?" question for the two losses the save queue does not cover, a
 * form somebody has started and not saved, and a save the server refused that nobody has seen yet.
 *
 * One listener for every form, so a new form is covered without asking for it. It reads only whether a
 * field has changed; the starting values stay in memory and go with the field. Forms with their own
 * guard (`useDirtyStateGuard`) keep it. A phone may close a page without asking, and no page can stop that.
 */
import { leaveAlreadyApproved } from "./use-dirty-state-guard";
import { SAVE_REFUSED_EVENT } from "./ward-save-failure";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Not somebody's work: finding things, secrets, and choices that only change what a list shows. */
const NOT_WORK =
  '[type="search"], [type="password"], [type="hidden"], [type="submit"], [type="button"], [role="searchbox"], [autocomplete="one-time-code"], [role="search"] *, [data-unload-free] *';
const FORM = 'form, [role="dialog"], [role="alertdialog"]';

const isField = (target: EventTarget | null): target is Field =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;

const valueOf = (field: Field) =>
  field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")
    ? String(field.checked)
    : field.value;

/** A phone's filter sheet is a dialog too, but closing the tab over it loses nothing. */
function onlyFilters(form: Element): boolean {
  const title =
    form.getAttribute("aria-label") ?? document.getElementById(form.getAttribute("aria-labelledby") ?? "")?.textContent;
  return /^\s*(filter|sort)/i.test(title ?? "");
}

/** Starts watching the page; the returned function stops it. */
export function watchUnsavedForms(): () => void {
  const before = new WeakMap<Field, string>();
  const changed = new Set<Field>();
  /** Fields sent by their form. They count again if the form says something is wrong, or is refused. */
  const sent = new Set<Field>();
  let refusedUnseen = false;

  const remember = (event: Event) => {
    if (isField(event.target) && !before.has(event.target)) before.set(event.target, valueOf(event.target));
  };
  const edit = (event: Event) => {
    const field = event.target;
    if (!isField(field) || field.matches(NOT_WORK)) return;
    const form = field.closest(FORM);
    if (!form || onlyFilters(form)) return;
    changed.add(field);
    sent.delete(field);
  };
  const submit = (event: Event) => {
    for (const field of changed) if (event.target instanceof Node && event.target.contains(field)) sent.add(field);
  };
  const refused = () => {
    refusedUnseen = true;
    sent.clear();
  };
  // Pressing anything on the page after the refusal shows means it has been seen.
  const seen = () => {
    refusedUnseen = false;
  };
  const unfinished = () => {
    for (const field of changed) {
      if (!field.isConnected) {
        changed.delete(field);
        sent.delete(field);
        continue;
      }
      if (valueOf(field) === before.get(field)) continue;
      if (!sent.has(field) || field.closest(FORM)?.querySelector('[aria-invalid="true"], [role="alert"]')) return true;
    }
    return false;
  };
  const warn = (event: BeforeUnloadEvent) => {
    if (leaveAlreadyApproved() || (!refusedUnseen && !unfinished())) return;
    event.preventDefault();
    event.returnValue = "";
  };

  document.addEventListener("focusin", remember, true);
  document.addEventListener("input", edit, true);
  document.addEventListener("change", edit, true);
  document.addEventListener("submit", submit, true);
  document.addEventListener("pointerdown", seen, true);
  document.addEventListener("keydown", seen, true);
  window.addEventListener(SAVE_REFUSED_EVENT, refused);
  window.addEventListener("beforeunload", warn);
  return () => {
    document.removeEventListener("focusin", remember, true);
    document.removeEventListener("input", edit, true);
    document.removeEventListener("change", edit, true);
    document.removeEventListener("submit", submit, true);
    document.removeEventListener("pointerdown", seen, true);
    document.removeEventListener("keydown", seen, true);
    window.removeEventListener(SAVE_REFUSED_EVENT, refused);
    window.removeEventListener("beforeunload", warn);
  };
}
