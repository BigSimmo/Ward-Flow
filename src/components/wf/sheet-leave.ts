"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { requestConfirm } from "./confirm-dialog";
import { useCloseOnBack } from "./sheet-history";

/**
 * R2-25-05 (Josh, 26 Dec 2026, card 30): one rule for every form in a sheet, drawer or dialog. When
 * something was typed or chosen and is not saved, Back, Escape, the close button and a swipe ask
 * before the form closes. It never asks when nothing changed, or after a save.
 *
 * The rule reads the form's own boxes, so a form needs no code of its own:
 * - `data-leave-free` on a part whose choices take effect at once (filters, a view switch) leaves it out;
 * - `data-own-leave` on a form that asks its own question, or keeps its draft, turns this one off;
 * - `data-unsaved` on a form that hides an earlier step says it still holds unsaved work;
 * - `data-sheet-close` marks a close button the form draws itself.
 *
 * Values are compared in memory while the form is open. Nothing is stored or sent.
 */
const FIELDS = [
  'input:not([enterkeyhint="search"]):not([type="hidden"]):not([type="search"]):not([type="button"]):not([type="submit"]):not([role="searchbox"])',
  "select",
  "textarea",
  '[role="radio"]',
  '[role="checkbox"]',
  '[role="switch"]',
  "[aria-pressed]",
  '[aria-haspopup="listbox"]:not(input)',
].join(",");
const TEXT_FIELD = 'textarea, input:not([type="checkbox"]):not([type="radio"])';
const PERSON_EVENTS = ["pointerdown", "keydown", "click", "input", "change", "focusout"] as const;

function valueOf(field: Element): string {
  if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio"))
    return String(field.checked);
  if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)
    return field.value;
  return field.getAttribute("aria-checked") ?? field.getAttribute("aria-pressed") ?? field.textContent ?? "";
}

function marked(panel: HTMLElement, attribute: string): boolean {
  return panel.hasAttribute(attribute) || panel.querySelector(`[${attribute}]`) !== null;
}

class FormWatch {
  private first = new Map<Element, string>();
  private last = new Map<Element, string>();
  private changed = new Set<Element>();
  private pending = false;
  private pressed: Element | null = null;
  constructor(
    private readonly panel: () => HTMLElement | null,
    private readonly counts: (field: Element) => boolean = () => true,
    /** Told after each read, for the forms on the page itself, which guard leaving the page. */
    private readonly onRead?: (unsaved: boolean) => void,
  ) {
    this.read(false);
  }
  /**
   * Notes what each newly drawn box holds, as soon as it is drawn. Without this, a list first read at
   * its own change (no press or timer in between) took the chosen value as what it held before.
   */
  meet() {
    for (const field of this.panel()?.querySelectorAll(FIELDS) ?? []) {
      if (this.first.has(field) || !this.counts(field)) continue;
      const value = valueOf(field);
      this.first.set(field, value);
      this.last.set(field, value);
    }
  }
  /** `byPerson`: a difference since the last read was made by the person, not by a board refresh. */
  private read(byPerson: boolean) {
    for (const field of this.panel()?.querySelectorAll(FIELDS) ?? []) {
      if (!this.counts(field)) continue;
      const value = valueOf(field);
      if (!this.first.has(field)) {
        // A box first seen while it is being typed in still names what it held before.
        const before =
          byPerson && field.matches(TEXT_FIELD)
            ? (field as HTMLInputElement | HTMLTextAreaElement).defaultValue
            : value;
        this.first.set(field, before);
        if (before !== value) this.changed.add(field);
      } else if (value !== this.last.get(field)) {
        if (byPerson) this.changed.add(field);
        else if (!this.changed.has(field)) this.first.set(field, value);
      }
      this.last.set(field, value);
    }
  }
  heard(event: Event) {
    const typed = event.type === "input" || event.type === "change";
    this.read(typed || this.pending);
    if (event.type === "click" || event.type === "keydown" || event.type === "change")
      this.pressed = event.target instanceof Element ? event.target : null;
    // Typing is not a save: a change the page sends by itself while the person types clears nothing.
    else if (event.type === "input") this.pressed = null;
    if (this.pending) return;
    this.pending = true;
    window.setTimeout(() => {
      this.read(true);
      this.pending = false;
      this.onRead?.(this.unsaved());
    }, 0);
  }
  /** The person went elsewhere on the page, so a save sent from there is not this form's. */
  left() {
    this.pressed = null;
  }
  /** Whether the form holds something typed or chosen that is not saved. */
  unsaved(): boolean {
    const panel = this.panel();
    if (!panel) return false;
    this.read(this.pending);
    if (panel !== document.body) {
      if (marked(panel, "data-own-leave")) return false;
      if (marked(panel, "data-unsaved")) return true;
    }
    for (const field of this.changed)
      if (panel.contains(field) && !field.closest("[data-leave-free]") && valueOf(field) !== this.first.get(field))
        return true;
    return false;
  }
  /** A change was saved. A choice that saves itself leaves typed boxes beside it unsaved. */
  saved(from: Element | null) {
    const choiceOnly = !!from?.closest(FIELDS) && !from.matches(TEXT_FIELD);
    this.read(this.pending);
    for (const field of [...this.first.keys()]) {
      if (choiceOnly && field.matches(TEXT_FIELD)) continue;
      this.first.set(field, valueOf(field));
      this.changed.delete(field);
    }
    this.onRead?.(this.unsaved());
  }
  reads(panel: HTMLElement | null): boolean {
    return panel !== null && this.panel() === panel;
  }
  get source() {
    return this.pressed;
  }
}

/** Open sheets, the top one last. */
const watches: FormWatch[] = [];
/** The forms drawn on the page itself (`usePageFormsUnsaved`). */
let pageWatch: FormWatch | null = null;
/** What closes or leaves a form from inside it. */
const LEAVES =
  '[data-sheet-close], a[href]:not([target="_blank"]):not([download]):not([href^="#"]):not([href^="tel:"])';
/** A close already agreed to, for the one close (or repeated Back) it leads to. */
let agreedUntil = 0;
let pressingAgain = false;
export function agreeSheetClose(): void {
  agreedUntil = Date.now() + 1000;
}
/** True while a sheet repeats a press the person has just agreed to, so no other guard asks again. */
export const sheetPressAgreed = () => pressingAgain;

/** How a sheet asks: the page's one confirm host gives it while mounted, so the dialog can ask with no import circle. */
let question: typeof requestConfirm | null = null;
export function setSheetQuestion(ask: typeof requestConfirm | null): void {
  question = ask;
}

/** The question is mounted on every Ward Flow page; a part drawn outside one has nothing to ask with. */
function mustAsk(watch: FormWatch | null): boolean {
  if (Date.now() < agreedUntil) {
    agreedUntil = 0;
    return false;
  }
  return question !== null && !!watch?.unsaved();
}

function askToClose(close: () => void) {
  void question?.({
    title: "Close without saving?",
    message: "What you entered here has not been saved.",
    confirmLabel: "Close without saving",
    cancelLabel: "Keep editing",
  }).then((confirmed) => {
    if (!confirmed) return;
    agreeSheetClose();
    pressingAgain = true;
    try {
      close();
    } finally {
      pressingAgain = false;
      agreedUntil = 0;
    }
  });
}

/**
 * Called as a change is sent from the form on top. Returns what to call once it is accepted, so the
 * form no longer counts as unsaved. A refused or failed change leaves it unsaved.
 */
export function noteFormSave(): () => void {
  const top = watches.at(-1);
  const sources = [top, pageWatch].flatMap((watch) => (watch?.source ? [{ watch, from: watch.source }] : []));
  return () => {
    // After the screen has caught up, so a choice that saves itself reads as its saved value.
    if (sources.length) window.setTimeout(() => sources.forEach(({ watch, from }) => watch.saved(from)), 0);
  };
}

/** `useCloseOnBack` with the leave question in front: returns the close for the form's own controls. */
export function useCloseAskingFirst(
  open: boolean,
  closeOnBack: boolean,
  onClose: () => void,
  panelRef: RefObject<HTMLElement | null>,
): () => void {
  const watchRef = useRef<FormWatch | null>(null);
  const onCloseRef = useRef(onClose);
  const closeRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const askFirst = useCallback(() => {
    if (!mustAsk(watchRef.current)) onCloseRef.current();
    // Answered, the close runs again from the start, so the form's own Back step is taken away too.
    else askToClose(() => closeRef.current());
  }, []);
  const close = useCloseOnBack(open && closeOnBack, askFirst);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    if (!open) return;
    const watch = new FormWatch(() => panelRef.current);
    watchRef.current = watch;
    watches.push(watch);
    const hear = (event: Event) => {
      // A screen may add its own modal handling to a kit dialog: both then read the one panel.
      const top = watches.at(-1);
      if (top !== watch && !top?.reads(panelRef.current)) return;
      const target = event.type === "click" && event.target instanceof Element ? event.target : null;
      const own = target?.closest<HTMLElement>(LEAVES);
      if (own && panelRef.current?.contains(own) && mustAsk(watch)) {
        // The form's own close button, or a link out of it: hold the press, ask, then press it again.
        event.preventDefault();
        event.stopPropagation();
        askToClose(() => own.click());
        return;
      }
      watch.heard(event);
    };
    for (const type of PERSON_EVENTS) document.addEventListener(type, hear, true);
    const drawn = new MutationObserver(() => watch.meet());
    drawn.observe(panelRef.current ?? document.body, { childList: true, subtree: true });
    return () => {
      drawn.disconnect();
      for (const type of PERSON_EVENTS) document.removeEventListener(type, hear, true);
      watches.splice(watches.indexOf(watch), 1);
      if (watchRef.current === watch) watchRef.current = null;
    };
  }, [open, panelRef]);

  return close;
}

/** A form on the page itself: a real `<form>`, or a part marked `data-leave-form`. Never a search. */
const PAGE_FORM = 'form:not([role="search"]), [data-leave-form]';
const NOT_PAGE_FORM = '[aria-modal="true"], [role="search"], [data-own-leave]';

/**
 * The same reading for the forms drawn on the page itself, all at once: whether any holds something
 * typed or chosen that is not saved. The one page guard uses it (`page-form-leave-guard.tsx`).
 */
export function usePageFormsUnsaved(): boolean {
  const [unsaved, setUnsaved] = useState(false);
  const watchRef = useRef<FormWatch | null>(null);
  useEffect(() => {
    const watch = new FormWatch(
      () => document.body,
      (field) => !!field.closest(PAGE_FORM) && !field.closest(NOT_PAGE_FORM),
      setUnsaved,
    );
    watchRef.current = watch;
    pageWatch = watch;
    const hear = (event: Event) => {
      const form = event.target instanceof Element && event.target.closest(PAGE_FORM);
      if (form && !form.closest(NOT_PAGE_FORM)) watch.heard(event);
      else if (event.type !== "focusout") watch.left();
    };
    for (const type of PERSON_EVENTS) document.addEventListener(type, hear, true);
    return () => {
      for (const type of PERSON_EVENTS) document.removeEventListener(type, hear, true);
      if (pageWatch === watch) pageWatch = null;
    };
  }, []);
  // A form that leaves the page (saved, or cancelled) holds nothing any more.
  useEffect(() => {
    if (!unsaved) return;
    const observer = new MutationObserver(() => setUnsaved(watchRef.current?.unsaved() ?? false));
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [unsaved]);
  return unsaved;
}
