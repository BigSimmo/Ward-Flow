"use client";

import { useReportSettingsSection } from "@/components/ward-management/hub/find-active-tab";
import { openWardEditBar, useWardEditBarAvailable } from "@/components/ward-management/shell/ward-drawer-bus";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useWardFormSave } from "../use-ward-form-save";
import {
  areCharacterShortcutsEnabled,
  useCharacterShortcutsPreference,
} from "@/components/ward-management/shell/ward-character-shortcuts";
import { perthCalendarDay } from "@/components/ward-management/ward-clock";
import { downloadBlob } from "@/components/ward-management/ward-download";

import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronRight, Search } from "lucide-react";

import { useWardAccessibilityPreference } from "@/components/ward-management/shell/ward-accessibility";
import {
  applyAppearance,
  applyGlare,
  useAppearanceStore,
  useGlareStore,
} from "@/components/ward-management/shell/ward-bar";
import { setRailOpenPreference, useRailOpenStore } from "@/components/ward-management/shell/ward-rail-preferences";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import {
  playSyntheticUrgentChime,
  setAudioBuzzPreference,
  useAudioBuzzPreference,
} from "@/components/ward-management/shell/ward-sound-store";
import {
  defaultWardConfiguration,
  describeInvalidConfiguration,
  mergeConfiguration,
  validateConfiguration,
  type WardConfiguration,
} from "@/components/ward-management/ward-configuration";
import type { WardCommandOutcome } from "@/components/ward-management/ward-shared-client";
import { clearReferralDraftSession } from "@/components/ward-management/referrals/referral-draft-lifecycle";
import { resetWardDemoBrowserState } from "@/components/ward-management/ward-browser-data";
import { useDirtyStateGuard } from "@/components/ward-management/use-dirty-state-guard";
import { UNDO_TOAST_MS } from "@/components/ward-management/ward-operational-defaults";
import {
  enableActNowNotifications,
  notificationSupport,
  setActNowNotificationPreference,
  useActNowNotificationPreference,
  type NotificationSupport,
} from "@/components/ward-management/shell/ward-act-now-notifications";
import { phonePushRow } from "@/components/ward-management/shell/ward-phone-push";
import { usePhonePush } from "@/components/ward-management/shell/ward-phone-push-switch";
import { changeDeviceAlerts } from "@/components/ward-management/settings/settings-device-alerts";
import {
  Avatar,
  Badge,
  Button,
  CountCircle,
  Hero,
  Kbd,
  PhoneHero,
  PhoneListRow,
  PhoneSheet,
  SrOnly,
  StatusGlyph,
  cx,
  useIsPhone,
  useOptionalToast,
  type ToastInput,
} from "@/components/wf";

import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";

// Help usage counts carry the how-to list, so they load only when the Ask help preview is on.
const WardHelpUsageCard = dynamic(
  withLoadRetry(() =>
    import("@/components/ward-management/help/ward-help-usage-card").then((m) => m.WardHelpUsageCard),
  ),
);
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { usePersonaDeskId, useShellPersonaRole } from "@/components/ward-management/settings/persona-sync";
import { ROLE_SCREENS, type WardAccessRole } from "@/components/ward-management/ward-role-access";
import { useConfigurationGate } from "@/components/ward-management/settings/settings-configuration-gate";
import { AccessSettings, DeskCoverSettings, showsAccessTab, showsStaffAccess } from "./access-settings";
import { OperatorSwitcherModal } from "@/components/ward-management/settings/operator-switcher-modal";
import {
  THEME_CHOICES,
  type ReferenceTab,
  type ThemeChoice,
} from "@/components/ward-management/settings/settings-panes";
import { useRowDensity, type RowDensity } from "@/components/ward-management/settings/row-density";
import { type SettingsSearchEntry } from "@/components/ward-management/settings/settings-search-index";
import { useSettingsDeskProfile } from "@/components/ward-management/settings/settings-desk-profile";
import { publishedThresholds } from "@/components/ward-management/settings/settings-thresholds";

import styles from "@/components/ward-management/settings/settings.module.css";
import rx from "./settings-layout.module.css";
import { SettingsDraftsCard } from "./settings-drafts-card";
import { WardDeskQrCard } from "./ward-desk-qr-card";
import { SettingsCommunityHours } from "@/components/ward-management/settings/settings-community-hours-lazy";
import { SettingsFold } from "./settings-fold";
import { SettingsProfileCard } from "./settings-profile-card";
import { SettingsSaveBar } from "./settings-save-bar";
import {
  copySettingsDiagnostics,
  isSurgePreset,
  ruleDiffs,
} from "@/components/ward-management/settings/settings-screen-model";
import { SettingsAlertsPane } from "./settings-alerts-check";
import { SettingsDisplayPane } from "./settings-display-pane";
import { openWardHelp } from "@/components/ward-management/help/ward-help-events";
import { SettingsDataSection, SettingsDemoTools, SettingsRulesFileCard } from "./settings-help-and-demo";
import { SettingsReferenceCard } from "./settings-reference-card";
import { SettingsRestoreDialog, type RestoreScope } from "./settings-restore-dialog";
import { SettingsReviewDialog } from "./settings-review-dialog";
import { rulesAwayFromDefault, surgeConfiguration } from "./settings-rule-catalogue";
import { RuleLastSave, SettingsRulesPane } from "./settings-rules-pane";
import {
  SECTION_ICONS,
  SECTION_LABELS,
  type SectionContext,
  findRedesignSettings,
  sectionForEntry,
  sectionFromHash,
  type SettingsSection,
} from "./settings-tabs";
import { SettingsWhoCan } from "./settings-who-can";
import {
  copyExecutiveSettingsDiagnostics,
  SettingsSourceHost,
  type SettingsSource,
} from "@/components/ward-management/settings/settings-operational-source";

/** Settings (owner-approved 8 Oct 2026; by login, Josh, 31 Oct 2026, "yes to all").
 * One page of sections, each shown only to the desks that use it, in the order that desk needs:
 * the statewide coordinator opens on the rule editor, the access admin on Access, every other desk on
 * This device. Desks the rules touch read a short "Rules that affect you". The coordinator and the
 * access admin have a closed Demo tools section (rules file, diagnostics, reset, reference tables,
 * feature switches). "Switch login (demo)" is hidden once real sign-in is on.
 * Operational desks edit drafts and audit each SET_CONFIGURATION; executive reports supply public
 * values, with individual record evidence explicitly unavailable. Save opens a review first, and a
 * loaded rules file lands in the same review. Never show controls nothing reads (D-72). Clock,
 * scenario and Reset belong in Tools (Q-7).
 */

export { copySettingsDiagnostics, maskDiagnosticMovement, maskDiagnosticPatient } from "./settings-screen-model";

export function SettingsScreen() {
  return <SettingsSourceHost>{(source) => <SettingsWorkspace source={source} />}</SettingsSourceHost>;
}

function SettingsWorkspace({ source }: { source: SettingsSource }) {
  const appearance = useAppearanceStore();
  const glare = useGlareStore();
  const railOpen = useRailOpenStore();
  const { configuration, now } = source;
  const operational = source.kind === "operational" ? source : null;
  const sharedEnabled = source.kind === "executive" ? source.authenticated : !!source.shared?.enabled;
  const configurationGate = useConfigurationGate(source.kind === "executive");
  const configurationBlockReason = configurationGate.allowed
    ? undefined
    : (configurationGate.reason ?? "Coordination rules can only be changed by a coordinator.");
  const thresholds = operational ? publishedThresholds(operational.movements, now, configuration) : null;

  /**
   * The six rules are edited as a local DRAFT of `state.configuration`, never applied directly.
   * Steppers, sliders, Surge and Import only ever call `setDraft`; the provider's value, and
   * everything that reads it, stays put until Save dispatches `SET_CONFIGURATION`.
   */
  const [draft, setDraft] = useState<WardConfiguration>(configuration);
  const [draftBase, setDraftBase] = useState<WardConfiguration>(configuration);
  const configurationSave = useWardFormSave("settings-configuration");
  const saving = configurationSave.pending;
  const savingRef = useRef(saving);
  useLayoutEffect(() => {
    savingRef.current = saving;
  });
  // Round 3: Save opens a review first; "file" when a loaded rules file put the draft there.
  const [review, setReview] = useState<"draft" | "file" | null>(null);
  // C09: a refused rules file keeps its reason beside Load, rather than in a passing toast.
  const [loadError, setLoadError] = useState<string | null>(null);
  // Show changed only: held here so desktop can keep the switch in the sticky section bar.
  const [changedOnly, setChangedOnly] = useState(false);
  const [localConfigurationFailure, setConfigurationFailure] = useState<string | null>(null);
  const configurationFailure = localConfigurationFailure ?? configurationSave.error ?? null;
  const latestConfiguration = useRef(configuration);
  useEffect(() => {
    latestConfiguration.current = configuration;
  }, [configuration]);
  // A clean form follows incoming settings. Dirty forms keep their original baseline so the
  // engine can merge unrelated edits and refuse an actual conflict rather than overwrite it.
  useEffect(() => {
    if (ruleDiffs(draftBase, draft).length === 0 && configuration !== draftBase) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- external workspace settings changed
      setDraft(configuration);
      setDraftBase(configuration);
    }
  }, [configuration, draft, draftBase]);
  // Settings by role (Josh, 3 Nov 2026, ST1, "yes to all"): every desk has You and Display, and
  // Alerts where alerts reach it. The coordinator also has Rules, which it opens on; the access admin
  // has Access and Data, and opens on Access. Demo tools show only on the demo site. A ward, ED or
  // coordinator desk asks for cover for a second place from You. Help, the tour and shortcuts live
  // in Help. Each desk's first section is the one it changes most.
  const access = useEffectiveWardAccess();
  const roleAccessOn = useWardFeatureFlag("role-access");
  // Josh, 3 Nov 2026 (stress test, "yes to all"): with Role access off the access in force is the
  // whole view, so Settings follows the desk being tried in the demo, as the rail's person does.
  const personaRole = useShellPersonaRole();
  const personaDeskId = usePersonaDeskId();
  const deskRole: WardAccessRole = !roleAccessOn && access.role === "coordinator" ? personaRole : access.role;
  const role: WardAccessRole = source.kind === "executive" ? "executive" : deskRole;
  const accessOn = roleAccessOn && showsAccessTab(access);
  // Settings overhaul (Josh, 16 Nov 2026): roles, requests and the access log are Staff access, on a
  // desk that manages roles, never inside Your desk.
  const staffAccessOn = roleAccessOn && showsStaffAccess(access);
  const helpAskOn = useWardFeatureFlag("help-ask");
  const editsRules = role === "coordinator";
  const alertsHere = role !== "admin" && role !== "executive";
  const demoSite = !sharedEnabled;
  const governanceOpen = ROLE_SCREENS[role].governance !== undefined;
  const sections: SettingsSection[] =
    role === "admin"
      ? [...(accessOn ? (["access"] as const) : []), "data", "display", "you"]
      : [
          ...(editsRules ? (["rules"] as const) : []),
          ...(alertsHere ? (["alerts"] as const) : []),
          "display",
          "you",
          ...(staffAccessOn ? (["access"] as const) : []),
        ];
  if (demoSite) sections.push("demo");
  const sectionContext: SectionContext = { editsRules, sections };
  // Desktop: the section last jumped to, marked in the tabs that stay in view above the page.
  const [activeSection, setActiveSection] = useState<SettingsSection>(sections[0]!);
  useReportSettingsSection(activeSection);
  const shownSection = sections.includes(activeSection) ? activeSection : sections[0]!;
  // On a phone the access admin's requests and roles sit open on the page, with no Access row.
  const accessInline = role === "admin";
  // Phone only: the section whose tall sheet is open. The desktop never reads it.
  const isPhone = useIsPhone();
  const [phoneSheet, setPhoneSheet] = useState<SettingsSection | null>(null);
  const editBarAvailable = useWardEditBarAvailable();
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  // Audit two #44: Display restores this browser only; the Rules tab restores the rules.
  const [restoreBrowserOnly, setRestoreBrowserOnly] = useState(false);
  const [isOperatorModalOpen, setIsOperatorModalOpen] = useState(false);
  // "Try another desk (demo)": the demo's desk switcher, which Find a setting still opens. Hidden once
  // real sign-in is on; the account menu on the person button is its everyday home (DK1).
  const switchLogin = sharedEnabled
    ? undefined
    : () => {
        if (source.kind === "executive") source.switchRole?.();
        else setIsOperatorModalOpen(true);
      };
  const [reducedMotion, setReducedMotion] = useWardAccessibilityPreference("reduced-motion");
  const [highContrast, setHighContrast] = useWardAccessibilityPreference("high-contrast");
  const [rowDensity, setRowDensity] = useRowDensity();
  const [characterShortcuts, setCharacterShortcuts] = useCharacterShortcutsPreference();
  const [audioBuzz, setAudioBuzz] = useAudioBuzzPreference();
  const [actNowNotifications] = useActNowNotificationPreference();
  const [notificationPermission, setNotificationPermission] = useState<NotificationSupport>("default");
  const [phonePush, setPhonePush] = usePhonePush();
  // The latest on or off asked of the one Alerts switch (`changeDeviceAlerts`).
  const alertsWanted = useRef<boolean | null>(null);
  useEffect(() => {
    const refresh = () => {
      setNotificationPermission(notificationSupport());
    };
    // The browser permission is external state: read after mount, and again when this tab regains
    // focus or another tab changes the switch, so the row never disagrees with the browser.
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
    };
  }, [actNowNotifications]);

  // v10 pass 3: every outcome on this page goes through the shared wf toast (one polite live
  // region for the whole app, set up by the ward layout). Words stay neutral; the glyph carries tone.
  const toast = useOptionalToast();
  const showToast = useCallback(
    (message: string, tone: ToastInput["tone"] = "info") => {
      toast?.push({ tone, title: message, duration: 3200 });
    },
    [toast],
  );
  // Audit settings-15 (Josh, 13 Oct 2026): Glare is a fourth Theme choice, so Theme never reads Dark
  // while the page is in Glare's light. One choice, one toast.
  const theme: ThemeChoice = glare ? "glare" : appearance;
  const chooseTheme = useCallback(
    (next: ThemeChoice) => {
      if (next === "glare") {
        applyGlare(true);
      } else {
        applyGlare(false);
        applyAppearance(next);
      }
      const label = THEME_CHOICES.find((choice) => choice.id === next)?.label ?? "Auto";
      showToast(`Theme set to ${label}.`);
    },
    [showToast],
  );
  const chooseRowDensity = useCallback(
    (next: RowDensity) => {
      setRowDensity(next);
      showToast(`Row density set to ${next === "compact" ? "Compact" : "Comfortable"}.`);
    },
    [setRowDensity, showToast],
  );

  // Open the section named in the address (#device, or an old tab such as #alerts or #profile). On a
  // desktop it scrolls into view; on a phone its sheet opens; Demo tools opens its fold first.
  const showSection = (section: SettingsSection) => {
    if (!sections.includes(section)) return;
    if (isPhone) {
      setPhoneSheet(section);
      return;
    }
    // R3 navigation tidy (5 Dec 2026): real tabs. The tab shows its own section alone, in place of
    // jumping down one long page, so the tab row and the page never disagree.
    setActiveSection(section);
    window.requestAnimationFrame(() => {
      // A link to the Access log lands on the log itself, not the top of Access.
      const target = window.location.hash === "#access-log" ? document.getElementById("access-log") : null;
      target?.scrollIntoView?.({ block: "start" });
    });
  };
  const openFromLink = useEffectEvent((hash: string) => {
    const fromLink = sectionFromHash(hash);
    if (fromLink) showSection(fromLink);
  });
  const openFromHash = useEffectEvent(() => {
    const fromHash = sectionFromHash();
    if (fromHash) showSection(fromHash);
  });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash is only readable after mount
    openFromHash();
    // A hash change while Settings is open (Help's Show me naming a section) opens it too.
    const onHashChange = () => openFromHash();
    // The app router changes the fragment without a `hashchange`, so a link to a section on this
    // page (the sidebar's "More display settings") opens it on click too.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href*='#']") : null;
      if (!link) return;
      const url = new URL(link.getAttribute("href") ?? "", window.location.href);
      if (url.pathname !== window.location.pathname) return;
      openFromLink(url.hash);
    };
    window.addEventListener("hashchange", onHashChange);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // Keep document attributes in sync when Settings is mounted without the layout helper.
  useEffect(() => {
    if (reducedMotion) document.documentElement.setAttribute("data-reduced-motion", "true");
    else document.documentElement.removeAttribute("data-reduced-motion");
    if (highContrast) document.documentElement.setAttribute("data-high-contrast", "true");
    else document.documentElement.removeAttribute("data-high-contrast");
  }, [reducedMotion, highContrast]);

  const diffs = useMemo(() => ruleDiffs(draftBase, draft), [draftBase, draft]);
  const unsavedCount = diffs.length;
  const hasUnsavedRules = unsavedCount > 0;
  useDirtyStateGuard({ isDirty: hasUnsavedRules });
  const isSurge = isSurgePreset(draft);
  const awayFromDefault = rulesAwayFromDefault(draft);

  // Recent rule saves, newest first, from the audit trail every save writes to.
  const ruleChanges = operational?.ruleChanges ?? null;

  const setRule = (patch: Partial<WardConfiguration>) => {
    if (configurationGate.allowed && !savingRef.current) setDraft((current) => ({ ...current, ...patch }));
  };

  const handleSurge = (choice: "standard" | "surge") => {
    if (!configurationGate.allowed || !operational) {
      showToast(configurationBlockReason!, "warning");
      return;
    }
    if ((choice === "surge") === isSurge) return;
    if (choice === "surge") {
      const surge = surgeConfiguration(draft);
      setRule({
        parallelReferralCap: surge.parallelReferralCap,
        edAccessTargetMinutes: surge.edAccessTargetMinutes,
        pullHoldMinutes: surge.pullHoldMinutes,
      });
      showToast("Surge values are in the draft. Save to apply them.");
    } else {
      const defaults = defaultWardConfiguration();
      setRule({
        parallelReferralCap: defaults.parallelReferralCap,
        edAccessTargetMinutes: defaults.edAccessTargetMinutes,
        pullHoldMinutes: defaults.pullHoldMinutes,
      });
      showToast("Standard values are in the draft. Save to apply them.");
    }
  };

  /** Complete only this command: another desk's incoming save cannot confirm ours. */
  const saveConfiguration = (
    requested: WardConfiguration,
    base: WardConfiguration,
    // Restore defaults replaces every rule, so another desk's newer change is refused, not kept.
    replaceAll: boolean,
    onAccepted: (applied: WardConfiguration, outcome: WardCommandOutcome) => void,
  ) => {
    if (!configurationGate.allowed || !operational) {
      setConfigurationFailure(configurationBlockReason!);
      showToast(configurationBlockReason!, "warning");
      return;
    }
    if (savingRef.current) return;
    setConfigurationFailure(null);
    configurationSave.submit(
      () =>
        operational.raise("SET_CONFIGURATION", {
          payload: requested,
          baseConfiguration: base,
          replaceAll,
        }),
      (outcome) => {
        const merged = mergeConfiguration(latestConfiguration.current, requested, base, replaceAll);
        const applied = merged.status === "merged" ? merged.configuration : requested;
        setDraft(applied);
        setDraftBase(applied);
        onAccepted(applied, outcome);
      },
    );
  };

  const handleSave = () => {
    if (!hasUnsavedRules) return;
    const before = draftBase;
    const requested = draft;
    saveConfiguration(requested, before, false, (applied, outcome) => {
      setPhoneSheet(null);
      setReview(null);
      const changed = ruleDiffs(before, requested);
      toast?.push({
        tone: "success",
        title: `${changed.join(", ")}, saved and recorded.`,
        undo: {
          durationMs: UNDO_TOAST_MS,
          onUndo: () => {
            if (savingRef.current) {
              showToast("Wait for the current rule change before undoing.", "warning");
              return false;
            }
            if (outcome.isCurrent?.() === false) {
              showToast("The workspace changed. This rule change can no longer be undone.", "warning");
              return undefined;
            }
            const inverse = mergeConfiguration(applied, before, requested);
            if (inverse.status !== "merged") {
              showToast("The saved rules changed. Review the current settings before undoing.", "warning");
              return undefined;
            }
            saveConfiguration(inverse.configuration, applied, false, () =>
              showToast("Rules back as they were. Recorded in the audit."),
            );

            return undefined;
          },
        },
      });
    });
  };

  const handleDiscard = () => {
    if (savingRef.current) return;
    const kept = draft;
    const keptBase = draftBase;
    setDraft({ ...configuration });
    setDraftBase(configuration);
    setConfigurationFailure(null);
    toast?.push({
      tone: "info",
      title: "Draft discarded.",
      undo: {
        durationMs: UNDO_TOAST_MS,
        onUndo: () => {
          if (savingRef.current) return false;
          setDraft(kept);
          setDraftBase(keptBase);

          return undefined;
        },
      },
    });
  };

  const handleExport = () => {
    try {
      const payload = {
        product: "BedChart Statewide Bed Coordination",
        version: 6,
        exportedAt: new Date().toISOString(),
        // Round 3: the saved rules, never an unsaved draft, and no display settings (Load reads
        // rules only, so a file that also carried the theme promised something Load never did).
        configuration,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const day = perthCalendarDay(new Date());
      const date = `${day.year}-${String(day.monthIndex + 1).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`;
      downloadBlob(blob, `bedchart-rules-${date}.json`);
      showToast("Saved rules downloaded.");
    } catch {
      showToast("The rules file could not be downloaded. Try again in a moment.");
    }
  };

  const handleCopyDiagnostics = async () => {
    try {
      if (operational) {
        await copySettingsDiagnostics({
          configuration,
          movements: operational.movements,
          patients: operational.patients,
        });
      } else {
        await copyExecutiveSettingsDiagnostics(configuration);
      }
      showToast(
        operational
          ? "Diagnostics copied to clipboard (records masked)."
          : "Diagnostics copied to clipboard (aggregate only).",
      );
    } catch {
      showToast("Diagnostics could not be copied. Try again in a moment.");
    }
  };

  const handleImport = (event: ChangeEvent<HTMLInputElement>) => {
    // H-0351: clear the picker straight away, so choosing the same file again always fires a change.
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!configurationGate.allowed) {
      showToast(configurationBlockReason!, "warning");
      return;
    }
    if (savingRef.current || !file) return;
    setLoadError(null);
    if (file.size > 10 * 1024 * 1024) {
      setLoadError("The rules file was not loaded: it is over 10 MB. Choose another file.");
      return;
    }
    const reader = new FileReader();

    reader.onload = (loaded) => {
      if (savingRef.current) return;
      try {
        const parsed: unknown = JSON.parse(loaded.target?.result as string);
        const payload =
          parsed && typeof parsed === "object" && !Array.isArray(parsed) && "configuration" in parsed
            ? parsed.configuration
            : parsed;
        const imported = validateConfiguration(payload);
        if (imported) {
          // Round 3: a file lands in the review, so it never changes a rule unseen.
          setDraft(imported);
          setPhoneSheet(null);
          setReview("file");
        } else {
          setLoadError(`The rules file was not loaded: ${describeInvalidConfiguration(payload)}. Choose another file.`);
        }
      } catch {
        setLoadError("The rules file was not loaded: it is not a rules file saved from Settings. Choose another file.");
      }
    };
    reader.onerror = () => setLoadError("This rules file could not be read. Select it again.");
    reader.readAsText(file);
  };

  const handleClearSession = () => {
    // Fence old form owners before clearing storage, including callbacks from mounted sheets.
    clearReferralDraftSession();
    try {
      const keys: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const key = window.sessionStorage.key(i);
        if (key && (key.startsWith("wf-draft:") || key.startsWith("ward-flow-") || key.startsWith("ward_flow_"))) {
          keys.push(key);
        }
      }
      keys.forEach((key) => window.sessionStorage.removeItem(key));
      // A2-7: the provider re-saves the day it shows after each change, so the local demo resets too.
      if (operational && !sharedEnabled) {
        operational.resetDemoState();
        // F-65: the demo day's browser leftovers go with it, and the tab returns to the coordinator.
        resetWardDemoBrowserState({ desk: true });
      }
      showToast(
        `Session data for this tab cleared.${operational && !sharedEnabled ? " The demonstration has restarted." : ""}`,
      );
    } catch {
      showToast("Session data could not be cleared. Clear this site's browser data before sharing the device.");
    }
  };

  const handleConfirmReset = (scope: RestoreScope) => {
    // Audit settings-18: everything a restore changes can come back from the toast, as a rule save
    // can. Undo puts the rules back with a second recorded save, so the audit keeps both.
    const before = {
      configuration,
      // The draft as it stands, unsaved edits included, so Undo gives those back too.
      draft,
      draftBase,
      buzz: audioBuzz,
      appearance,
      glare,
      railOpen,
      rowDensity,
      reducedMotion,
      highContrast,
      characterShortcuts,
    };
    const withBrowser = scope === "rules-and-browser";
    // Round 3: every browser setting the dialog lists comes back, not only theme, glare, sidebar and buzz.
    const restoreBrowser = () => {
      setAudioBuzz(true);
      setAudioBuzzPreference(true);
      applyAppearance("auto");
      applyGlare(false);
      setRailOpenPreference(true);
      setRowDensity("comfortable");
      setReducedMotion(false);
      setHighContrast(false);
      setCharacterShortcuts(true);
    };
    const putBrowserBack = () => {
      setAudioBuzz(before.buzz);
      setAudioBuzzPreference(before.buzz);
      applyAppearance(before.appearance);
      applyGlare(before.glare);
      setRailOpenPreference(before.railOpen);
      setRowDensity(before.rowDensity);
      setReducedMotion(before.reducedMotion);
      setHighContrast(before.highContrast);
      setCharacterShortcuts(before.characterShortcuts);
    };
    // A desk that cannot change the rules restores only its own browser.
    if (scope === "browser" || !configurationGate.allowed || !operational) {
      restoreBrowser();
      setIsResetModalOpen(false);
      toast?.push({
        tone: "success",
        title: "This browser's settings restored.",
        undo: { durationMs: UNDO_TOAST_MS, onUndo: () => void putBrowserBack() },
      });
      return;
    }
    const defaults = defaultWardConfiguration();
    saveConfiguration(defaults, before.configuration, true, (applied, outcome) => {
      if (withBrowser) restoreBrowser();
      setIsResetModalOpen(false);
      toast?.push({
        tone: "success",
        title: withBrowser ? "Rules and this browser restored. Recorded in the audit." : "Rules restored and recorded.",
        undo: {
          durationMs: UNDO_TOAST_MS,
          onUndo: () => {
            if (savingRef.current) {
              showToast("Wait for the current rule change before undoing.", "warning");
              return false;
            }
            if (outcome.isCurrent?.() === false) {
              showToast("The workspace changed. This restore can no longer be undone.", "warning");
              return undefined;
            }
            const inverse = mergeConfiguration(applied, before.configuration, defaults);
            if (inverse.status !== "merged") {
              showToast("The saved rules changed. Review the current settings before undoing.", "warning");
              return undefined;
            }
            saveConfiguration(inverse.configuration, applied, false, () => {
              setDraft({ ...before.draft });
              setDraftBase(before.draftBase);
              if (withBrowser) putBrowserBack();
              showToast("Settings back as they were. Recorded in the audit.");
            });

            return undefined;
          },
        },
      });
    });
  };

  /* Find a setting ------------------------------------------------------------------------- */
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [findOpen, setFindOpen] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [reference, setReference] = useState<ReferenceTab>("thresholds");
  const findRef = useRef<HTMLInputElement>(null);
  // "Switch login (demo)" is hidden once real sign-in is on, so Find does not offer it either.
  const results = findRedesignSettings(query, sections, 7, editsRules).filter(
    // The access rows exist only while Role access shows them (under You on a desk without Access).
    (entry) =>
      // One door to Go to a desk (A27, 26 Nov 2026): the person button holds it, so Find a setting
      // no longer offers a second one.
      entry.id !== "go-to-desk" &&
      (entry.tab !== "access" || accessOn) &&
      // Cover is offered only where its card shows: Your desk or Staff access, never the access
      // admin's or an Executive desk's Settings, nor any desk while Role access is off.
      (entry.id !== "cover" || (accessOn && role !== "admin")) &&
      // A phone's Display sheet leaves out the keyboard shortcuts row.
      !(isPhone && entry.id === "character-shortcuts") &&
      // Audit two #68: the changed-only switch shows only once a rule differs, so Find offers it only then.
      (entry.id !== "changed-only" || awayFromDefault > 0 || changedOnly),
  );

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (areCharacterShortcutsEnabled() && event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        findRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!highlight) return;
    const frame = window.requestAnimationFrame(() => {
      const element = document.querySelector<HTMLElement>(`[data-setting="${highlight}"]`);
      // A row inside a closed fold (the rules file, the reference tables) opens the fold first.
      const fold = element?.closest("details");
      if (fold && !fold.open) fold.open = true;
      element?.classList.add(styles.hit);
      element?.scrollIntoView?.({ block: "center", behavior: wardScrollBehavior() });
      const control = element?.matches("button, a, input")
        ? element
        : element?.querySelector<HTMLElement>("button, a[href], input");
      control?.focus({ preventScroll: true });
    });
    const clear = window.setTimeout(() => setHighlight(null), 1800);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(clear);
      document.querySelector(`[data-setting="${highlight}"]`)?.classList.remove(styles.hit);
    };
  }, [highlight, reducedMotion]);

  const jumpTo = (entry: SettingsSearchEntry) => {
    setQuery("");
    setFindOpen(false);
    if (entry.id === "go-to-desk" && switchLogin) {
      switchLogin();
      return;
    }
    if (entry.id === "open-help") {
      openWardHelp("tasks");
      return;
    }
    const section = sectionForEntry(entry, sectionContext);
    if (section === null) return;
    if (!isPhone) setActiveSection(section);
    // Fixed defaults and Clinical values sit behind the reference card's tabs; show them first.
    if (entry.id === "fixed-defaults") setReference("defaults");
    if (entry.id === "clinical-values") setReference("clinical");
    // Phone: every setting opens its section's sheet (D-257: Theme, Row density and Buzz sound are in
    // Display and Alerts now); only the access admin's Access sits open on the page.
    if (isPhone) setPhoneSheet(accessInline && section === "access" ? null : section);
    setHighlight(entry.id);
    setQuery("");
    setFindOpen(false);
  };

  const onFindKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && results[activeIndex]) {
      event.preventDefault();
      jumpTo(results[activeIndex]);
    } else if (event.key === "Escape") {
      setQuery("");
      setFindOpen(false);
    }
  };

  const showResults = findOpen && query.trim().length > 0;

  const findSetting = (
    <div className={styles.find}>
      <label className={styles.findBox}>
        <Search size={14} aria-hidden="true" />
        <input
          ref={findRef}
          type="search"
          role="combobox"
          aria-label="Find a setting"
          aria-expanded={showResults}
          aria-controls="settings-find-results"
          aria-activedescendant={
            showResults && results[activeIndex] ? `settings-find-${results[activeIndex].id}` : undefined
          }
          aria-autocomplete="list"
          placeholder="Find a setting"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setFindOpen(true);
          }}
          onFocus={() => setFindOpen(true)}
          onBlur={() => window.setTimeout(() => setFindOpen(false), 120)}
          onKeyDown={onFindKeyDown}
        />
        <Kbd className={styles.findKey}>/</Kbd>
      </label>
      {showResults ? (
        <ul id="settings-find-results" className={styles.findResults} role="listbox" aria-label="Settings found">
          {results.length === 0 ? (
            <li className={styles.findEmpty} role="presentation">
              No setting matches
            </li>
          ) : (
            results.map((entry, index) => (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- combobox option: the input handles the keys through aria-activedescendant
              <li
                key={entry.id}
                id={`settings-find-${entry.id}`}
                role="option"
                aria-selected={index === activeIndex}
                className={cx(styles.findOption, index === activeIndex && styles.findActive)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => jumpTo(entry)}
              >
                <span className={styles.findLabel}>{entry.label}</span>
                <span className={styles.findTab}>
                  {SECTION_LABELS[sectionForEntry(entry, sectionContext) ?? "you"]}
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );

  const openRestore = (browserOnly: boolean) => {
    // On a phone the sheet closes first, so the restore dialog is the only layer.
    setPhoneSheet(null);
    setRestoreBrowserOnly(browserOnly);
    setIsResetModalOpen(true);
  };

  // The rule editor is the coordinator's. A coordinator who is not the statewide one sees it read
  // only, with one line saying why, and no save bar. Every other desk reads "Rules that affect you".
  const readOnlyWords = configurationBlockReason ?? null;

  // The rule editor, then the rules file and the reference tables that go with it.
  const restoresRules = editsRules && configurationBlockReason === undefined;
  const rulesContent = editsRules ? (
    <>
      {/* UX review (D-270): the filter of the rules sits with the rules, not in the tab row. On a phone
          the rules pane's own top line already carries it, so it shows once (D-276). */}
      {/* Audit two #68: the switch shows only once a rule differs from its default. States B review:
          with Restore defaults moved to the tab row, the head is drawn only when it holds the switch. */}
      <SettingsRulesPane
        draft={draft}
        configuration={configuration}
        movements={operational?.movements ?? null}
        now={now}
        ruleChanges={ruleChanges}
        setRule={setRule}
        isSurge={isSurge}
        onSurge={handleSurge}
        blockReason={configurationBlockReason}
        readOnlyWords={readOnlyWords}
        changedOnly={changedOnly}
        onChangedOnly={setChangedOnly}
        // Settings redesign (5 Dec 2026 mock-up): the rules' own status, last save and Restore sit at
        // the head of the Rules section on every width, not in the page band.
        statusInHero={!isPhone}
        onRestore={restoresRules ? () => openRestore(false) : undefined}
      />
      {operational ? (
        // Q26 (clinical sitting 26 Dec 2026): the place to enter each community team's hours.
        <SettingsFold
          title="Community team hours"
          sub="Opening hours and closed days, for the reply clock"
          testId="ward-settings-community-hours-fold"
        >
          <SettingsCommunityHours
            configuration={configuration}
            raise={operational.raise}
            blockReason={configurationBlockReason}
          />
        </SettingsFold>
      ) : null}
      <SettingsFold
        title="Rules file and reference tables"
        sub="Save or load the rules as a file, and the fixed figures behind them"
        testId="ward-settings-rules-more"
      >
        <SettingsRulesFileCard
          onDownload={handleExport}
          onLoad={handleImport}
          loadUnavailable={configurationBlockReason}
          loadError={loadError}
        />
        <SettingsReferenceCard reference={reference} onReferenceChange={setReference} thresholds={thresholds} />
      </SettingsFold>
    </>
  ) : null;

  const testBuzz = () => {
    playSyntheticUrgentChime();
    showToast("Test buzz played.");
  };

  const alertsContent = () => (
    <SettingsAlertsPane
      notifications={actNowNotifications}
      permission={notificationPermission}
      phonePush={phonePush}
      onAlertsChange={(next) => {
        void changeDeviceAlerts(next, {
          phone: phonePushRow(phonePush),
          wanted: alertsWanted,
          setBrowserPreference: setActNowNotificationPreference,
          enableBrowser: enableActNowNotifications,
          onPermission: setNotificationPermission,
          setPhone: setPhonePush,
          toast: showToast,
        });
      }}
      buzz={audioBuzz}
      onBuzzChange={(next) => {
        setAudioBuzz(next);
        setAudioBuzzPreference(next);
        showToast(next ? "Buzz sound on." : "Buzz sound off.");
      }}
      onTestBuzz={testBuzz}
      showToast={showToast}
    />
  );

  const displayContent = (phoneQuick: boolean) => (
    <SettingsDisplayPane
      phoneQuick={phoneQuick}
      onRestore={() => openRestore(true)}
      theme={theme}
      onThemeChange={chooseTheme}
      reducedMotion={reducedMotion}
      onReducedMotionChange={(next) => {
        setReducedMotion(next);
        showToast(`Reduce motion ${next ? "on" : "off"}.`);
      }}
      highContrast={highContrast}
      onHighContrastChange={(next) => {
        setHighContrast(next);
        showToast(`High contrast ${next ? "on" : "off"}.`);
      }}
      rowDensity={rowDensity}
      onRowDensityChange={chooseRowDensity}
      characterShortcuts={characterShortcuts}
      onCharacterShortcutsChange={setCharacterShortcuts}
      // Shown only while a bottom-bar editor is mounted and has a choice to offer.
      onEditBottomBar={
        editBarAvailable
          ? () => {
              // The phone's Display sheet closes first, so the bar's editor is the one sheet open.
              setPhoneSheet(null);
              openWardEditBar();
            }
          : undefined
      }
    />
  );

  // ST1 (Josh, 3 Nov 2026): every section but the rule editor is one readable column of cards.
  const displayColumns = (phoneQuick: boolean) => <div className={rx.accessStack}>{displayContent(phoneQuick)}</div>;
  const alertsColumns = () => (alertsHere ? <div className={rx.accessStack}>{alertsContent()}</div> : null);

  // Staff access: cover (a statewide coordinator's), requests, roles and the access log, then the
  // read-only Who can change what. A ward or ED desk keeps its own cover in Your desk.
  const accessContent = (role === "admin" ? accessOn : staffAccessOn) ? (
    // Final round: the wrapper keeps the pane's card gap, which a plain block dropped (the cards touched).
    <div data-setting="access" className={rx.accessStack}>
      <AccessSettings />
      <SettingsWhoCan />
    </div>
  ) : null;

  const youContent = (
    <div className={cx(rx.accessStack, rx.youGrid)}>
      <SettingsProfileCard now={now} />
      {role === "executive" ? null : <SettingsDraftsCard />}
      {role === "ward" ? <WardDeskQrCard demoUnitId={roleAccessOn ? undefined : personaDeskId} /> : null}
      {accessOn && role !== "admin" && !staffAccessOn ? <DeskCoverSettings /> : null}
    </div>
  );

  const about = { shared: sharedEnabled, auditAvailable: ruleChanges !== null, governanceOpen };
  const dataContent =
    role === "admin" ? (
      <SettingsDataSection
        onDownload={handleExport}
        onCopyDiagnostics={handleCopyDiagnostics}
        reference={
          <SettingsReferenceCard reference={reference} onReferenceChange={setReference} thresholds={thresholds} />
        }
        about={about}
      />
    ) : null;

  const demoContent = demoSite ? (
    <>
      <SettingsDemoTools
        movementCount={operational?.movements.length ?? null}
        eventCount={operational?.eventLog?.length ?? (operational ? 0 : null)}
        onClearSession={handleClearSession}
        onCopyDiagnostics={role === "admin" ? undefined : handleCopyDiagnostics}
        about={role === "admin" ? undefined : about}
      />
      {helpAskOn ? <WardHelpUsageCard /> : null}
    </>
  ) : null;

  // Simplify Settings (Josh, 8 Nov 2026): the save bar shows only while a rule is unsaved, on any
  // section, so Save is never a greyed button on a page with nothing to save. A desk that lost the
  // right to change the rules with a draft open still sees it, Save greyed with the reason, so the
  // draft can be discarded.
  const saveBar = editsRules ? (
    <SettingsSaveBar
      diffs={diffs}
      onRulesTab
      onReview={() => showSection("rules")}
      saving={saving}
      blockReason={configurationBlockReason}
      onDiscard={handleDiscard}
      onSave={() => setReview("draft")}
    />
  ) : null;

  const overlays = (
    <>
      <SettingsRestoreDialog
        open={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        onConfirm={handleConfirmReset}
        pending={saving}
        rulesUnavailable={configurationBlockReason}
        onlyBrowser={restoreBrowserOnly}
      />
      <SettingsReviewDialog
        open={review !== null}
        onClose={() => setReview(null)}
        base={draftBase}
        draft={draft}
        movements={operational?.movements ?? null}
        now={now}
        fromFile={review === "file"}
        saving={saving}
        blockReason={configurationBlockReason}
        onSave={handleSave}
      />
      {isOperatorModalOpen ? (
        <OperatorSwitcherModal isOpen={isOperatorModalOpen} onClose={() => setIsOperatorModalOpen(false)} />
      ) : null}
      <WardPrototypeFooter
        testId="ward-settings-governance"
        className={cx(styles.footerFollows, rx.footerInColumn)}
        note={
          sharedEnabled
            ? "Synthetic data · Not approved for clinical use · Coordination rules are saved to the shared workspace. Appearance preferences apply to this browser."
            : "Synthetic data · Not approved for clinical use · Coordination rules stay in this device's demo workspace. Appearance preferences apply to this browser."
        }
      />
    </>
  );

  const refusedLine = configurationFailure ? (
    <p className={styles.refused} role="alert" data-testid="ward-settings-configuration-refused">
      <StatusGlyph tone="danger" size={10} />
      <strong>Rule change not saved.</strong> {configurationFailure}
    </p>
  ) : null;
  // #788: the band names the desk in use, not the coordinator demo profile, on every role.
  const deskProfile = useSettingsDeskProfile();

  /* Phone (v10): its own design, never a reflow of the desktop. A compact profile hero, Find a
     setting, the four settings people change on a phone, then the five areas as rows that open
     tall sheets. Rules keep the stepper; unsaved rules pin a save bar and the sheet has Save in
     its foot. */
  /* Page tops (Josh, 9 Nov 2026): one calm line says whether this phone or desk alerts at all, the
     same on/off the Alerts row reads, with a way straight to Alerts. */
  const alertsOn = actNowNotifications || phonePushRow(phonePush).checked;
  if (isPhone) {
    const areaSummary: Record<SettingsSection, string> = {
      // Settings redesign round 2 (5 Dec 2026): each row says where its section stands, as the
      // desktop section list does. Alerts' Off chip says off once; its line names the buzz only.
      rules:
        readOnlyWords !== null
          ? "Read only"
          : hasUnsavedRules
            ? `${unsavedCount} unsaved`
            : `${awayFromDefault === 0 ? "All at default" : `${awayFromDefault} changed`} · ${isSurge ? "Surge" : "Standard"}`,
      alerts: alertsOn ? `On · Buzz sound ${audioBuzz ? "on" : "off"}` : "Turn on to get act-now alerts here",
      display: `${THEME_CHOICES.find((choice) => choice.id === theme)?.label ?? "Auto"} · ${
        rowDensity === "compact" ? "Compact" : "Comfortable"
      }`,
      access: role === "admin" ? "Roles, requests and the access log" : "Cover, roles, requests and the access log",
      data: "Rules file, bug report copy, reference tables",
      you: accessOn && !staffAccessOn ? "Shift and cover" : "Shift and screens",
      demo: "Reset the demo, feature switches",
    };
    const sheetTab = phoneSheet;
    const sheetContent: Record<SettingsSection, ReactNode> = {
      rules: rulesContent,
      alerts: alertsColumns(),
      display: displayColumns(true),
      access: accessContent,
      data: dataContent,
      you: youContent,
      demo: demoContent,
    };
    const roleIsName = deskProfile.name === deskProfile.role;
    const adminSections: readonly SettingsSection[] = ["access", "data", "demo"];
    const phoneGroups = [
      {
        id: "yours",
        title: "Settings",
        sections: sections.filter((section) => !adminSections.includes(section)),
      },
      {
        id: "admin",
        title: "Admin",
        sections: sections.filter(
          (section) => adminSections.includes(section) && !(accessInline && section === "access"),
        ),
      },
    ];
    return (
      <div
        className={cx(styles.screen, styles.phoneScreen)}
        data-testid="ward-settings-screen"
        data-ward-design="v10-phone"
      >
        <main id="main-content" className={styles.phoneMain}>
          <PhoneHero
            level={1}
            opensPage
            data-testid="ward-settings-profile"
            // Round 5 (Josh, 5 Dec 2026: "a better header part more like today"): today's header.
            title={
              <span className={styles.phoneWho}>
                <Avatar
                  name={deskProfile.name}
                  initials={deskProfile.initials}
                  size="lg"
                  me
                  online
                  decorative
                  className={styles.avatar}
                />
                {/* Note 14 phone polish: the role sits beside the avatar under the name, so the band is
                    one compact identity row rather than a name line and a role line under it. */}
                <span className={styles.phoneWhoText}>
                  <span className={styles.phoneWhoName}>{deskProfile.name}</span>
                  {/* Settings overhaul (Josh, 16 Nov 2026): role and desk on one quiet line, as on a computer. */}
                  <span className={styles.phoneWhoRole}>
                    <SrOnly>, </SrOnly>
                    {roleIsName ? deskProfile.location : `${deskProfile.role} · ${deskProfile.location}`}
                  </span>
                </span>
              </span>
            }
            eyebrow={deskProfile.location}
            className={cx(styles.phoneProfile, rx.phoneTop)}
            // Settings overhaul (Josh, 16 Nov 2026): no "Alerts are off" card on a phone. The Alerts row
            // below carries an Off chip instead, so the header is the person and Find a setting only.
            actions={findSetting}
          />
          {refusedLine}
          {accessInline ? (
            <section className={styles.phoneSection} aria-label={SECTION_LABELS.access}>
              {accessContent}
            </section>
          ) : null}

          {/* Settings overhaul (Josh, 16 Nov 2026): no "On this phone" block. Theme and Row density
              live in Display and Buzz sound in Alerts, so the page is the areas only: your own
              settings first, then admin work (Staff access, Demo tools) in its own group below. */}
          {phoneGroups.map((group) =>
            group.sections.length ? (
              <section key={group.id} className={styles.phoneSection} aria-labelledby={`settings-phone-${group.id}`}>
                <h2
                  id={`settings-phone-${group.id}`}
                  // The page header already says Settings, so only the Admin group shows its heading.
                  className={group.id === "yours" ? styles.srOnly : styles.phoneHead}
                >
                  {group.title}
                </h2>
                <ul className={styles.phoneList}>
                  {group.sections.map((section) => {
                    const Icon = SECTION_ICONS[section];
                    return (
                      <PhoneListRow
                        key={section}
                        as="li"
                        data-testid={`ward-settings-phone-area-${section}`}
                        leading={
                          <span
                            className={cx(
                              styles.phoneAreaTile,
                              section === "alerts" && alertsOn ? undefined : styles[`tile_${section}`],
                            )}
                            aria-hidden="true"
                          >
                            <Icon size={18} aria-hidden="true" className={styles.phoneAreaIcon} />
                          </span>
                        }
                        name={SECTION_LABELS[section]}
                        meta={areaSummary[section]}
                        value={
                          section === "rules" && hasUnsavedRules ? (
                            <CountCircle n={unsavedCount} label="unsaved" />
                          ) : section === "alerts" && !alertsOn ? (
                            <span className={styles.phoneAreaValue} data-testid="ward-settings-alerts-off">
                              <Badge tone="warning" size="sm">
                                Off
                              </Badge>
                              <ChevronRight size={16} aria-hidden="true" className={styles.phoneChevron} />
                            </span>
                          ) : (
                            <ChevronRight size={16} aria-hidden="true" className={styles.phoneChevron} />
                          )
                        }
                        onSelect={() => setPhoneSheet(section)}
                      />
                    );
                  })}
                </ul>
              </section>
            ) : null,
          )}

          {hasUnsavedRules && sheetTab === null ? (
            <div
              className={styles.phoneSaveBar}
              data-wf-phone-foot-bar=""
              role="region"
              aria-label="Unsaved rule changes"
              data-testid="unsaved-draft-inspector"
            >
              <span className={cx(styles.phoneSaveText, rx.wrapText)}>
                <StatusGlyph tone="info" size={9} />
                {diffs.join(", ")}
              </span>
              <Button variant="sec" onClick={handleDiscard} disabled={saving} data-testid="btn-discard-draft">
                Discard
              </Button>
              <Button
                variant="pri"
                icon={Check}
                onClick={() => setReview("draft")}
                disabledReason={configurationBlockReason ?? (saving ? "Saving the rule change." : undefined)}
                data-testid="btn-save-draft"
              >
                {saving ? "Saving…" : unsavedCount === 1 ? "Save 1 change" : `Save ${unsavedCount} changes`}
              </Button>
            </div>
          ) : null}

          <PhoneSheet
            open={sheetTab !== null}
            onClose={() => setPhoneSheet(null)}
            height="tall"
            data-testid="ward-settings-phone-sheet"
            title={sheetTab ? SECTION_LABELS[sheetTab] : "Settings"}
            description={
              // Round 3: a desk that cannot save is never told "Save to apply".
              sheetTab === "rules"
                ? readOnlyWords !== null
                  ? `Read only · ${readOnlyWords}`
                  : "Changes wait for Save. Each save is recorded in the audit"
                : sheetTab === "access"
                  ? "Each change asks for your password again"
                  : sheetTab === "display" || sheetTab === "alerts"
                    ? "Saves at once · this device only"
                    : undefined
            }
            primary={
              sheetTab === "rules" && hasUnsavedRules
                ? {
                    label: saving ? "Saving…" : unsavedCount === 1 ? "Save 1 change" : `Save ${unsavedCount} changes`,
                    disabledReason: configurationBlockReason ?? (saving ? "Saving the rule change." : undefined),
                    onAction: () => setReview("draft"),
                  }
                : { label: "Done", onAction: () => setPhoneSheet(null) }
            }
            secondary={
              sheetTab === "rules" && hasUnsavedRules ? { label: "Discard", onAction: handleDiscard } : undefined
            }
          >
            {sheetTab ? <div className={styles.phoneSheetBody}>{sheetContent[sheetTab]}</div> : null}
          </PhoneSheet>

          {overlays}
        </main>
      </div>
    );
  }

  // Settings redesign (5 Dec 2026 mock-up): one quiet line per section in the section list.
  const themeWord = THEME_CHOICES.find((choice) => choice.id === theme)?.label ?? "Auto";
  const STRIP_SECTIONS: ReadonlySet<SettingsSection> = new Set(["rules", "alerts", "display"]);
  const sectionStatus: Record<SettingsSection, { text: string; warn?: boolean } | null> = {
    rules: {
      text: hasUnsavedRules
        ? `${unsavedCount} unsaved`
        : `${awayFromDefault === 0 ? "All at default" : `${awayFromDefault} changed`} · ${isSurge ? "Surge" : "Standard"}`,
    },
    alerts: alertsOn ? { text: `On · Buzz ${audioBuzz ? "on" : "off"}` } : { text: "Off on this device", warn: true },
    display: { text: `${themeWord} · ${rowDensity === "compact" ? "Compact" : "Comfortable"}` },
    you: { text: accessOn && !staffAccessOn ? "Shift and cover" : "Shift and screens" },
    access: { text: "Roles and access log" },
    data: { text: "Rules file and diagnostics" },
    demo: { text: "Reset and switches" },
  };

  const sectionContent: Record<SettingsSection, ReactNode> = {
    rules: rulesContent,
    alerts: alertsColumns(),
    display: displayColumns(false),
    access: accessContent,
    data: dataContent,
    you: youContent,
    demo: demoContent,
  };

  return (
    <div className={styles.screen} data-testid="ward-settings-screen" data-ward-design="workspaces">
      <main id="main-content" className={styles.main}>
        <h1 className={styles.srOnly}>Settings</h1>
        {/* Note 14 (Josh, 8 Nov 2026): who you are, large, with role and desk on one quiet line and
            Find a setting on the right; under a hairline, one strip says where the rules stand, the
            last save and how saving works. The section tabs sit below in a full-width bar that stays
            in view while a long section scrolls, with Show changed only beside them. */}
        {/* Settings redesign (5 Dec 2026 mock-up): the band names the page, as every other page does.
            Who you are already shows in the sidebar; the rules' status moves to the section list. */}
        {/* Round 5 (Josh, 5 Dec 2026): today's header (who you are, Find a setting, the status strip),
            with Alerts and Display added to the strip; each opens its section. */}
        <Hero
          className={cx(styles.band, rx.bandCompact, rx.profileHero)}
          testId="ward-settings-profile"
          lead={
            <Avatar
              name={deskProfile.name}
              initials={deskProfile.initials}
              online
              decorative
              className={cx(styles.avatar, rx.heroAvatar)}
            />
          }
          title={deskProfile.name}
          titleMeta={
            <span className={rx.heroMeta}>
              {deskProfile.name === deskProfile.role
                ? deskProfile.location
                : `${deskProfile.role} · ${deskProfile.location}`}
            </span>
          }
          aside={findSetting}
          footKind="actions"
          foot={
            <dl className={rx.heroStrip} data-testid="ward-settings-status-strip">
              {editsRules ? (
                <div className={rx.heroCell}>
                  <dt>Rules</dt>
                  <dd data-testid="ward-settings-save-bar">
                    <button type="button" className={rx.heroJump} onClick={() => showSection("rules")}>
                      <StatusGlyph tone={hasUnsavedRules ? "info" : "success"} size={8} />
                      {hasUnsavedRules
                        ? `${unsavedCount} unsaved`
                        : awayFromDefault === 0
                          ? "All at default"
                          : `${awayFromDefault} changed from default`}
                      <span className={rx.heroQuiet}>· {isSurge ? "Surge" : "Standard"}</span>
                    </button>
                  </dd>
                </div>
              ) : null}
              {alertsHere ? (
                <div className={rx.heroCell}>
                  <dt>Alerts</dt>
                  <dd data-testid="ward-settings-strip-alerts">
                    <button type="button" className={rx.heroJump} onClick={() => showSection("alerts")}>
                      <StatusGlyph tone={alertsOn ? "success" : "warning"} size={8} />
                      {alertsOn ? "On on this device" : "Off on this device"}
                    </button>
                  </dd>
                </div>
              ) : null}
              <div className={rx.heroCell}>
                <dt>Display</dt>
                <dd data-testid="ward-settings-strip-display">
                  <button type="button" className={rx.heroJump} onClick={() => showSection("display")}>
                    {THEME_CHOICES.find((choice) => choice.id === theme)?.label ?? "Auto"}
                    <span className={rx.heroQuiet}>· {rowDensity === "compact" ? "Compact" : "Comfortable"}</span>
                  </button>
                </dd>
              </div>
              {editsRules ? (
                <div className={rx.heroCell}>
                  <dt>Last save</dt>
                  <dd data-testid="ward-settings-recent-changes" data-setting="recent-changes">
                    <RuleLastSave ruleChanges={ruleChanges} now={now} />
                  </dd>
                </div>
              ) : null}
            </dl>
          }
        />

        {refusedLine}

        {/* Settings redesign (5 Dec 2026 mock-up): a section list on the left, the chosen section on the
            right, one column. Each entry says where that section stands, so the page says it once. On
            a narrower screen the list becomes one row of tabs above the section. */}
        <div className={rx.split}>
          {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused tab */}
          <div
            className={rx.sideNav}
            role="tablist"
            aria-label="Settings sections"
            aria-orientation="vertical"
            data-testid="ward-settings-section-tabs"
            onKeyDown={(event) => {
              const last = sections.length - 1;
              const at = sections.indexOf(shownSection);
              const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
              const back = event.key === "ArrowUp" || event.key === "ArrowLeft";
              const next = forward
                ? at >= last
                  ? 0
                  : at + 1
                : back
                  ? at <= 0
                    ? last
                    : at - 1
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? last
                      : -1;
              const target = sections[next];
              if (target === undefined) return;
              event.preventDefault();
              showSection(target);
              document.getElementById(`settings-tab-${target}`)?.focus();
            }}
          >
            {sections.map((section) => {
              const current = section === shownSection;
              const Icon = SECTION_ICONS[section];
              const status = sectionStatus[section];
              return (
                <button
                  key={section}
                  type="button"
                  role="tab"
                  id={`settings-tab-${section}`}
                  aria-selected={current}
                  aria-controls={`settings-section-${section}`}
                  tabIndex={current ? 0 : -1}
                  onClick={() => showSection(section)}
                  className={rx.sideItem}
                  data-testid={`ward-settings-jump-${section}`}
                >
                  <Icon size={18} aria-hidden="true" className={rx.sideIcon} />
                  <span className={rx.sideText}>
                    <span className={rx.sideLabel}>
                      {/* A strip section has no status line, so its dot shows at every width. */}
                      {status?.warn ? (
                        <StatusGlyph
                          tone="warning"
                          size={8}
                          className={STRIP_SECTIONS.has(section) ? "" : rx.narrowDot}
                        />
                      ) : null}
                      {SECTION_LABELS[section]}
                      {section === "rules" && hasUnsavedRules ? <CountCircle n={unsavedCount} label="unsaved" /> : null}
                    </span>
                    {/* V4-36 (D-436): Rules, Alerts and Display already stand in the strip above, so the
                        section list drops their second line and keeps the warning dot. */}
                    {status && !STRIP_SECTIONS.has(section) ? (
                      <span className={cx(rx.sideStatus, status.warn && rx.sideWarn)}>
                        {status.warn ? <StatusGlyph tone="warning" size={8} /> : null}
                        {status.text}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          <div className={rx.sections}>
            {sections.map((section) => (
              <section
                key={section}
                id={`settings-section-${section}`}
                className={rx.section}
                role="tabpanel"
                aria-labelledby={`settings-tab-${section}`}
                data-pane={section}
                hidden={section !== shownSection}
              >
                {/* REG-259: the Display card carries this heading itself, so it is not said twice. */}
                {section === "display" ? null : <h2 className={styles.srOnly}>{SECTION_LABELS[section]}</h2>}
                {sectionContent[section]}
              </section>
            ))}
          </div>
        </div>

        {saveBar}

        {overlays}
      </main>
    </div>
  );
}
