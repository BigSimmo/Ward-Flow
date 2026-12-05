"use client";

import {
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Check, type LucideIcon } from "lucide-react";
import { cx, present } from "./cx";
import { Icon } from "./icon";
import { Kbd } from "./primitives";
import { SearchField } from "./search-field";
import styles from "./overlay.module.css";

export type MenuItem =
  | {
      kind?: "item";
      id: string;
      label: ReactNode;
      icon?: LucideIcon;
      /** Right-aligned meta, such as a count or a short reason. */
      meta?: ReactNode;
      kbd?: string;
      /** `danger` only for an act-now or destructive choice. */
      tone?: "danger";
      /** Keeps the item focusable with `aria-disabled`; show why in `meta`. */
      disabled?: boolean;
      /**
       * Makes the item checkable: `menuitemcheckbox` (or `menuitemradio` with `checkable:
       * "radio"`) with `aria-checked` and a tick when checked. The caller owns the state and
       * flips it in `onSelect`.
       */
      checked?: boolean;
      /** Checkable role. Defaults to `checkbox` when `checked` is set. */
      checkable?: "checkbox" | "radio";
      /**
       * Close the menu after selecting. Defaults to true, except checkbox items, which stay open
       * so several can be toggled in one visit.
       */
      closeOnSelect?: boolean;
      onSelect: () => void;
    }
  | { kind: "separator"; id: string }
  | { kind: "heading"; id: string; label: ReactNode };

type ActionableMenuItem = Exclude<MenuItem, { kind: "separator" | "heading" }>;

type MenuTriggerProps = {
  ref: RefObject<HTMLButtonElement | null>;
  "aria-haspopup": "menu" | "dialog";
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
};

const CLIPS = /^(hidden|clip|auto|scroll)$/;

/**
 * The part of the screen a panel inside `element` can actually be seen in: the window, cut down by
 * every ancestor that clips (the page scroller stops at the rail, WS3, 4 Nov 2026) and by a scroller's
 * own scroll-padding (top: its pinned top bar; bottom: the phone dock), so a panel never opens under them.
 */
function visibleArea(element: HTMLElement) {
  // When the window itself scrolls (no rail, tablet widths), the root's scroll padding is the
  // pinned top bar, so the visible area starts below it.
  const rootPad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const area = { top: rootPad, left: 0, right: document.documentElement.clientWidth, bottom: window.innerHeight };
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const css = getComputedStyle(node);
    const clipsX = CLIPS.test(css.overflowX);
    const clipsY = CLIPS.test(css.overflowY);
    if (!clipsX && !clipsY) continue;
    const rect = node.getBoundingClientRect();
    if (clipsX) {
      area.left = Math.max(area.left, rect.left);
      area.right = Math.min(area.right, rect.right);
    }
    if (clipsY) {
      area.top = Math.max(area.top, rect.top + (parseFloat(css.scrollPaddingTop) || 0));
      // States B review: and its scroll-padding-bottom, where the phone dock sits, so a long menu
      // (Privacy's Jump to) stops above the dock and scrolls instead of running behind it.
      area.bottom = Math.min(area.bottom, rect.bottom - (parseFloat(css.scrollPaddingBottom) || 0));
    }
  }
  return area;
}

/**
 * True when `element` sits in a row that slides sideways only (`overflow-x` auto or scroll with
 * `overflow-y` hidden), such as the hero's quick chips on a phone. A panel drawn inside that row is
 * cut to the row's height, and focusing its first item scrolls the row up out of view, so the panel
 * is pinned to the window instead (the Capacity "Bed meeting" menu, 10 Nov 2026).
 */
function inSidewaysRow(element: HTMLElement) {
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const css = getComputedStyle(node);
    if (/^(auto|scroll)$/.test(css.overflowX) && /^(hidden|clip)$/.test(css.overflowY)) return true;
  }
  return false;
}

/** Where a `position: fixed` box measures from: the window, or an ancestor that makes itself the
 * containing block (a transform, filter, backdrop filter or paint containment). */
function fixedOrigin(element: HTMLElement) {
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const css = getComputedStyle(node);
    if (
      css.transform !== "none" ||
      css.filter !== "none" ||
      (css.backdropFilter && css.backdropFilter !== "none") ||
      /paint|layout|strict|content/.test(css.contain)
    ) {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, top: rect.top };
    }
  }
  return { left: 0, top: 0 };
}

/*
 * Keeps an open panel inside the window. It drops below its trigger, so a trigger low on the page or
 * a long list ran off the bottom with no way to reach the last items, and an anchor near the right
 * edge pushed it off the side. It flips above when there is more room there, caps its height to the
 * room it has and scrolls inside, and slides sideways back into view. In a sideways-only row it is
 * pinned to the window beside its trigger and follows it as the page scrolls.
 */
export function usePanelFit(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!open || !anchor || !panel) return;
    const style = panel.style;
    const pinned = inSidewaysRow(anchor);
    function fit() {
      // A resize (rotation, a narrower window) refits from the stylesheet placement.
      style.top = style.bottom = style.maxHeight = style.overflowY = style.translate = "";
      style.position = style.left = style.right = "";
      const trigger = anchor!.getBoundingClientRect();
      if (pinned) {
        const origin = fixedOrigin(panel!);
        // The stylesheet placement says which edge the panel lines up with: its trigger's left edge
        // (`start`) or right edge (`end`).
        const placed = panel!.getBoundingClientRect();
        const alignEnd = Math.abs(placed.right - trigger.right) < Math.abs(placed.left - trigger.left);
        style.position = "fixed";
        style.top = `${trigger.bottom + 6 - origin.top}px`;
        style.bottom = "auto";
        if (alignEnd) {
          style.left = `${trigger.right - origin.left - placed.width}px`;
          style.right = "auto";
        } else {
          style.left = `${trigger.left - origin.left}px`;
        }
      }
      const box = panel!.getBoundingClientRect();
      if (!box.width) return;
      const area = pinned
        ? { top: 0, left: 0, right: document.documentElement.clientWidth, bottom: window.innerHeight }
        : visibleArea(anchor!);
      const below = area.bottom - trigger.bottom - 14;
      const above = trigger.top - area.top - 14;
      if (box.height > below) {
        if (above > below) {
          if (pinned) {
            style.top = `${trigger.top - 6 - box.height - fixedOrigin(panel!).top}px`;
          } else {
            style.top = "auto";
            style.bottom = "calc(100% + 6px)";
          }
        }
        const room = Math.max(above, below);
        if (box.height > room) {
          style.maxHeight = `${room}px`;
          style.overflowY = "auto";
          if (pinned && above > below) style.top = `${trigger.top - 6 - room - fixedOrigin(panel!).top}px`;
        }
      }
      const right = area.right - 8;
      const left = area.left + 8;
      if (box.left < left) style.translate = `${Math.round(left - box.left)}px 0`;
      else if (box.right > right)
        style.translate = `${Math.max(Math.round(right - box.right), Math.round(left - box.left))}px 0`;
    }
    fit();
    window.addEventListener("resize", fit);
    // A pinned panel follows its trigger when the page, or the row itself, scrolls.
    if (pinned) window.addEventListener("scroll", fit, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", fit);
      if (pinned) window.removeEventListener("scroll", fit, { capture: true });
    };
  }, [open, anchorRef, panelRef]);
}

/** Closes on a pointer press outside the anchor. */
export function useOutsidePress(open: boolean, anchorRef: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const anchor = anchorRef.current;
      if (anchor && event.target instanceof Node && !anchor.contains(event.target)) onClose();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, anchorRef, onClose]);
}

/** The plain text of a label, read through elements, arrays and numbers; "" when it has none. */
function labelText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(labelText).join("");
  if (isValidElement(node)) return labelText((node.props as { children?: ReactNode }).children);
  return "";
}

/**
 * Keeps the choices whose label holds every typed word (headings are not matched); headings with
 * no choice left drop out. A choice whose label has no readable text stays visible.
 */
function filterMenuItems(items: MenuItem[], query: string): MenuItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  const out: MenuItem[] = [];
  let heading: MenuItem | undefined;
  let pending: MenuItem[] = [];
  const flush = () => {
    if (pending.length > 0) out.push(...(heading ? [heading] : []), ...pending);
    pending = [];
  };
  for (const item of items) {
    if (item.kind === "heading") {
      flush();
      heading = item;
    } else if (item.kind === "separator") {
      flush();
      heading = undefined;
    } else {
      const text = labelText(item.label).toLowerCase();
      if (text === "" || words.every((word) => text.includes(word))) pending.push(item);
    }
  }
  flush();
  return out;
}

export type MenuProps = {
  /** Accessible name of the menu. */
  label: string;
  items: MenuItem[];
  /** Renders the trigger. Spread the props onto a real `<button>`. */
  trigger: (props: MenuTriggerProps) => ReactNode;
  align?: "start" | "end";
  className?: string;
  onOpenChange?: (open: boolean) => void;
  /**
   * Puts the kit's search field above a long menu (U47: the handover Show menu has about 100 rows).
   * The value is the field's spoken name ("Find a place"). Typing keeps the choices whose words match
   * every typed word; headings with no choice left drop out.
   */
  filterLabel?: string;
};

/**
 * Glass menu with full keyboard support: arrows, Home and End, type-ahead, Escape returns focus
 * to the trigger, Tab closes. Items are real buttons with `role="menuitem"`, or
 * `menuitemcheckbox` / `menuitemradio` with `aria-checked` when they carry `checked`.
 */
export function Menu({
  label,
  items: allItems,
  trigger,
  align = "start",
  className,
  onOpenChange,
  filterLabel,
}: MenuProps) {
  const menuId = useId();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const items = useMemo(
    () => filterMenuItems(allItems, filterLabel === undefined ? "" : query),
    [allItems, filterLabel, query],
  );
  const [open, setOpenState] = useState(false);
  const [active, setActive] = useState(0);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  const actionableCount = items.filter((item) => item.kind === undefined || item.kind === "item").length;
  /** One checkable item reserves the tick column on every item, so labels stay aligned. */
  const hasCheckable = items.some(
    (item) =>
      (item.kind === undefined || item.kind === "item") && (item.checked !== undefined || item.checkable !== undefined),
  );

  const setOpen = useCallback(
    (next: boolean) => {
      if (!next) setQuery("");
      setOpenState(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );

  const close = useCallback(
    (returnFocus: boolean) => {
      setOpen(false);
      if (returnFocus) triggerRef.current?.focus();
    },
    [setOpen],
  );

  const closeFromOutside = useCallback(() => close(false), [close]);
  useOutsidePress(open, anchorRef, closeFromOutside);
  usePanelFit(open, anchorRef, menuPanelRef);

  useEffect(() => {
    if (!open) return;
    // The panel is already fitted to the window, so only the panel itself scrolls to the item, never
    // the page behind it (a plain focus() could slide a clipped page sideways).
    // Typing in the search field resets the active row to 0; focus must stay in the field then.
    if (searchRef.current && document.activeElement === searchRef.current) return;
    const item = itemRefs.current[active];
    item?.focus({ preventScroll: true });
    item?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [open, active]);

  const openAt = (position: "first" | "last") => {
    if (actionableCount === 0) return;
    setActive(position === "first" ? 0 : actionableCount - 1);
    setOpen(true);
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openAt("first");
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAt("last");
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = actionableCount;
    if (count === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (current + 1) % count);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (current - 1 + count) % count);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(count - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") {
      if (event.shiftKey) {
        // Shift+Tab goes back to the trigger the menu opened from, here or inside a modal.
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else {
        // Park focus on the trigger before the menu unmounts, so the browser's (or a modal's) Tab
        // step carries on from there rather than dropping to the page. The closing panel goes
        // inert so a modal's Tab cycle does not step back into it.
        menuPanelRef.current?.setAttribute("inert", "");
        triggerRef.current?.focus({ preventScroll: true });
        close(false);
      }
    } else if (event.key.length === 1 && /\S/.test(event.key)) {
      // Typeahead keys stay in the menu so page shortcuts (Shift+T, /, [) do not fire too.
      event.stopPropagation();
      // With a search field, a typed letter goes there (the key lands in the field it now has focus).
      if (filterLabel !== undefined && !event.ctrlKey && !event.metaKey && !event.altKey) {
        searchRef.current?.focus();
        return;
      }
      const char = event.key.toLowerCase();
      for (let step = 1; step <= count; step += 1) {
        const position = (active + step) % count;
        const text = itemRefs.current[position]?.textContent?.trim().toLowerCase() ?? "";
        if (text.startsWith(char)) {
          setActive(position);
          break;
        }
      }
    }
  };

  const positionOf = new Map<string, number>();
  for (const item of items) {
    if (item.kind === undefined || item.kind === "item") positionOf.set(item.id, positionOf.size);
  }

  /** Items between headings or separators; a heading's items render inside its group. */
  const menuSections: Array<
    | { kind: "separator"; id: string }
    | { kind: "items"; heading?: Extract<MenuItem, { kind: "heading" }>; items: ActionableMenuItem[] }
  > = [];
  for (const item of items) {
    if (item.kind === "separator") menuSections.push({ kind: "separator", id: item.id });
    else if (item.kind === "heading") menuSections.push({ kind: "items", heading: item, items: [] });
    else {
      const last = menuSections.at(-1);
      if (last?.kind === "items") last.items.push(item);
      else menuSections.push({ kind: "items", items: [item] });
    }
  }

  const renderItem = (item: ActionableMenuItem) => {
    const position = positionOf.get(item.id) ?? 0;
    const checkable = item.checkable ?? (item.checked !== undefined ? ("checkbox" as const) : undefined);
    const closeOnSelect = item.closeOnSelect ?? checkable !== "checkbox";
    return (
      <button
        key={item.id}
        ref={(node) => {
          itemRefs.current[position] = node;
        }}
        type="button"
        role={checkable === "radio" ? "menuitemradio" : checkable ? "menuitemcheckbox" : "menuitem"}
        aria-checked={checkable ? Boolean(item.checked) : undefined}
        tabIndex={position === active ? 0 : -1}
        aria-disabled={item.disabled || undefined}
        className={cx(styles.item, item.tone === "danger" && styles.danger)}
        onMouseEnter={() => setActive(position)}
        onClick={() => {
          if (item.disabled) return;
          if (closeOnSelect) close(true);
          item.onSelect();
        }}
      >
        {hasCheckable ? (
          <span className={styles.itemCheck} aria-hidden="true">
            {checkable && item.checked ? <Icon icon={Check} size={14} /> : null}
          </span>
        ) : null}
        {item.icon ? <Icon icon={item.icon} size={16} className={styles.itemIcon} /> : null}
        <span className={styles.itemLabel}>{item.label}</span>
        {present(item.meta) ? <span className={styles.itemMeta}>{item.meta}</span> : null}
        {item.kbd ? <Kbd>{item.kbd}</Kbd> : null}
      </button>
    );
  };

  const menuBody = menuSections.map((section) =>
    section.kind === "separator" ? (
      <div key={section.id} role="separator" className={styles.separator} />
    ) : section.heading ? (
      // A heading names its items as a group, so screen readers announce it inside the menu.
      <div key={section.heading.id} role="group" aria-labelledby={`${menuId}-${section.heading.id}`}>
        <div id={`${menuId}-${section.heading.id}`} role="presentation" className={styles.heading}>
          {section.heading.label}
        </div>
        {section.items.map(renderItem)}
      </div>
    ) : (
      <Fragment key={section.items[0]?.id}>{section.items.map(renderItem)}</Fragment>
    ),
  );

  return (
    <span ref={anchorRef} className={cx(styles.anchor, className)}>
      {trigger({
        ref: triggerRef,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": open ? menuId : undefined,
        onClick: () => (open ? close(false) : openAt("first")),
        onKeyDown: onTriggerKeyDown,
      })}
      {open ? (
        filterLabel === undefined ? (
          // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused tab, option or item
          <div
            ref={menuPanelRef}
            id={menuId}
            role="menu"
            aria-label={label}
            className={cx(styles.glass, styles.panel, align === "end" ? styles.end : styles.start)}
            onKeyDown={onMenuKeyDown}
          >
            {menuBody}
          </div>
        ) : (
          <div
            ref={menuPanelRef}
            className={cx(styles.glass, styles.panel, align === "end" ? styles.end : styles.start)}
          >
            <div className={styles.menuSearch}>
              <SearchField
                label={filterLabel}
                placeholder={filterLabel}
                value={query}
                onValueChange={(next) => {
                  setQuery(next);
                  setActive(0);
                }}
                inputRef={searchRef}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActive(0);
                    itemRefs.current[0]?.focus({ preventScroll: true });
                  } else if (event.key === "Escape" && query === "") {
                    event.preventDefault();
                    close(true);
                  } else if (event.key === "Tab" && event.shiftKey) {
                    event.preventDefault();
                    close(true);
                  } else if (event.key === "Tab") {
                    // As in the list: park focus on the trigger so the Tab step carries on from it.
                    menuPanelRef.current?.setAttribute("inert", "");
                    triggerRef.current?.focus({ preventScroll: true });
                    close(false);
                  }
                }}
              />
            </div>
            {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused item */}
            <div id={menuId} role="menu" aria-label={label} onKeyDown={onMenuKeyDown}>
              {menuBody}
              {actionableCount === 0 ? (
                <p className={styles.menuNoMatch} role="status">
                  Nothing matches.
                </p>
              ) : null}
            </div>
          </div>
        )
      ) : null}
    </span>
  );
}

type PopoverCloseOptions = {
  restoreFocus?: boolean;
};

/**
 * What `close` accepts: nothing (focus returns to the trigger), a boolean or options naming whether
 * it should, or the click event itself, in which case a click on a link leaves focus where the
 * navigation puts it.
 */
type PopoverCloseArgument =
  PopoverCloseOptions | boolean | { target?: EventTarget | null; currentTarget?: EventTarget | null };

export type PopoverProps = {
  /** Accessible name of the popover dialog. */
  label: string;
  trigger: (props: MenuTriggerProps) => ReactNode;
  /** Content. Receives `close` so an action inside can dismiss it. */
  children: (close: (options?: PopoverCloseArgument) => void) => ReactNode;
  align?: "start" | "end";
  className?: string;
  panelClassName?: string;
};

/** The chosen answer in a pop-up of choices: a checked radio or option, or a pressed toggle. */
const POPOVER_CURRENT_CHOICE = [
  '[role="radio"][aria-checked="true"]:not([disabled])',
  '[role="menuitemradio"][aria-checked="true"]:not([disabled])',
  '[role="option"][aria-selected="true"]:not([disabled])',
  'input[type="radio"]:checked:not([disabled])',
  'button[aria-pressed="true"]:not([disabled])',
].join(", ");

/**
 * Non-modal glass popover (filters, small pickers, pop-outs). Escape and an outside press close
 * it, and Escape returns focus to the trigger. Focus moves to the current choice inside on open
 * (a checked radio, a selected option or a pressed toggle), else the first control.
 */
export function Popover({ label, trigger, children, align = "start", className, panelClassName }: PopoverProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const skipReturnFocusRef = useRef(false);

  // Focus goes back to the trigger after Escape or an in-place action inside, not after an outside press, Tab-out, or link navigation.
  const [returnFocus, setReturnFocus] = useState(false);
  const close = useCallback(() => {
    setReturnFocus(false);
    setOpen(false);
  }, []);
  const closeAndReturn = useCallback((options?: PopoverCloseArgument) => {
    let shouldRestore = true;
    if (typeof options === "boolean") {
      shouldRestore = options;
    } else if (options && typeof options === "object") {
      if ("restoreFocus" in options && typeof (options as PopoverCloseOptions).restoreFocus === "boolean") {
        shouldRestore = Boolean((options as PopoverCloseOptions).restoreFocus);
      } else if ("target" in options || "currentTarget" in options) {
        const target =
          ((options as { target?: unknown }).target as Element | null) ??
          ((options as { currentTarget?: unknown }).currentTarget as Element | null);
        if (target && typeof target.closest === "function" && target.closest("a[href]")) {
          shouldRestore = false;
        }
      }
    }
    setOpen(false);
    setReturnFocus(shouldRestore);
  }, []);
  useOutsidePress(open, anchorRef, close);
  usePanelFit(open, anchorRef, panelRef);

  useEffect(() => {
    if (!open && returnFocus) {
      if (!skipReturnFocusRef.current) {
        triggerRef.current?.focus();
      }
      skipReturnFocusRef.current = false;
    }
  }, [open, returnFocus]);

  useEffect(() => {
    if (!open) return;
    skipReturnFocusRef.current = false;
    const panel = panelRef.current;
    // Spec item 14 (C07, 13 Nov 2026): a pop-up of choices opens on its current choice, so arrows
    // move from the answer already given; anything else opens on its first control.
    const current = panel?.querySelector<HTMLElement>(POPOVER_CURRENT_CHOICE);
    const first = panel?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    (current ?? first ?? panel)?.focus({ preventScroll: true });
  }, [open]);

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      closeAndReturn({ restoreFocus: true });
    } else if (event.key === "ArrowDown" && !open) {
      event.preventDefault();
      setReturnFocus(false);
      setOpen(true);
    }
  };

  return (
    <span ref={anchorRef} className={cx(styles.anchor, className)}>
      {trigger({
        ref: triggerRef,
        "aria-haspopup": "dialog",
        "aria-expanded": open,
        "aria-controls": open ? panelId : undefined,
        onClick: () => {
          setReturnFocus(false);
          setOpen((value) => !value);
        },
        onKeyDown: onTriggerKeyDown,
      })}
      {open ? (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- catches Escape or arrow keys bubbling up from the focused control inside
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          className={cx(
            styles.glass,
            styles.panel,
            styles.popover,
            align === "end" ? styles.end : styles.start,
            panelClassName,
          )}
          onClickCapture={(event) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest?.("a[href]")) {
              skipReturnFocusRef.current = true;
              queueMicrotask(() => {
                if (panelRef.current) {
                  skipReturnFocusRef.current = false;
                }
              });
            }
          }}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (next && !anchorRef.current?.contains(next)) {
              close();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              skipReturnFocusRef.current = false;
              closeAndReturn({ restoreFocus: true });
            } else if (event.key === "Tab") {
              const panel = panelRef.current;
              const focusables = panel
                ? Array.from(
                    panel.querySelectorAll<HTMLElement>(
                      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                    ),
                  ).filter((el) => !el.closest("[hidden], [inert]"))
                : [];
              const first = focusables[0];
              const last = focusables.at(-1);
              if (
                focusables.length === 0 ||
                (!event.shiftKey && document.activeElement === last) ||
                (event.shiftKey && (document.activeElement === first || document.activeElement === panel))
              ) {
                // Park focus on the trigger before the panel unmounts, so the browser's own Tab step
                // carries on from there (the control after the trigger, or the one before it for
                // Shift+Tab) rather than from a removed element.
                triggerRef.current?.focus({ preventScroll: true });
                close();
              }
            }
          }}
        >
          {children(closeAndReturn)}
        </div>
      ) : null}
    </span>
  );
}
