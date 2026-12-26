/**
 * Ward Flow design-system primitives (`src/components/wf`). Build every page from these; never copy a primitive into a screen.
 * Contract: `design/v9/design-system-v9.md` (Sections 8–14). Tokens: `src/app/ward-flow-v9-tokens.css`.
 */
export { cx } from "./cx";
export { dur, durMinutes, clk } from "./format";
export { Quiet, Units } from "./units";
export { guessPhoneFromRequest, guessTabletFromRequest } from "./phone-guess";
export {
  WfServerPhoneProvider,
  useIsPhone,
  useIsTabletLandscape,
  useIsTabletPortrait,
  useMediaQuery,
  WF_PHONE_QUERY,
  WF_TABLET_LANDSCAPE_QUERY,
  WF_TABLET_PORTRAIT_QUERY,
} from "./use-is-phone";
export { StatusGlyph, Dot, type WfTone } from "./status-glyph";
export { Icon } from "./icon";
export {
  SrOnly,
  Kbd,
  Count,
  CountBubble,
  CountCircle,
  Spinner,
  IconTile,
  WindowWord,
  type CountWindow,
} from "./primitives";
export { FormalName } from "./formal-name";
export { Button, DisabledReason, buttonClass, type ButtonProps, type ButtonSize } from "./button";
// Shared design parts (D-192): the parts screens use are exported below (WindowWord is in primitives).
export { Badge } from "./badge";
export { Card, CardHead, CardBody, CardFoot } from "./card";
export { Hero, HeroStat, type HeroNextStep } from "./hero";
export { HeroFootSlotProvider } from "./hero-foot-slot";
export {
  HeroTop,
  HeroFigures,
  HeroAct,
  HeroQuickChips,
  HeroBand,
  HeroPill,
  heroChipClassName,
  type HeroFigureItem,
  type HeroActProps,
  type HeroChipItem,
  type HeroBandCell,
  type HeroRenderPress,
} from "./hero-top";
export { FolderTabs } from "./folder-tabs";
export { folderTabClasses } from "./folder-tab-classes";
export { useWfBandActive, useWfBandBleed, registerWfBandHero, WF_BAND_SCROLLED_PX } from "./band";
export {
  CheckingFoot,
  Frac,
  StepsDots,
  OccupancyRing,
  WardCapacityRow,
  WardCapacityRows,
  GroupHead,
  SinceYouLooked,
  type CheckingItem,
  type SinceItem,
} from "./v10-parts";
export {
  HeroChip,
  HeroChips,
  FactGrid,
  StatusPill,
  rowDim,
  TimeRail,
  JourneyStrip,
  type JourneyStage,
} from "./v10-pass2";
export { RowSpark, RowTrend, trendDelta, DeltaTwin } from "./v10-pass4";
export { Meter, StackBar, Legend, type WfFill, type StackSegment } from "./stat";
export {
  Tabs,
  PillTabs,
  TabPanel,
  Segmented,
  HeroTrack,
  FilterChip,
  AppliedFilter,
  ChipGroup,
  type ChoiceItem,
} from "./choice";
export { DataRow, TierTile, tableClasses } from "./table";
export { Sheet, Drawer } from "./sheet";
export { registerSheetBackApproval, sheetHistoryEntries } from "./sheet-history";
export { DrawerPager, type DrawerPagerProps } from "./drawer-pager";
export {
  PanelDrawer,
  DrawerFacts,
  DrawerFootRow,
  type PanelDrawerProps,
  type DrawerTab,
  type DrawerFact,
} from "./drawer";
export { Menu, Popover, type MenuItem } from "./menu";
export { ToastView } from "./toast";
export { Dialog } from "./dialog";
export { OverlayPortal, OverlayScope } from "./overlay-root";
export { useModalFocus, type UseModalFocusOptions } from "./use-modal-focus";
export { useSheetRestore } from "./sheet-restore";
export { cycleTabWithin, focusIsLost } from "./focus-return";
export { rememberOpener, returnFocusToOpener, type FocusOpener } from "./focus-opener";
export { StateLine, type StateKind } from "./state";
export { PanelBoundary } from "./panel-boundary";
export {
  ToastDeviceSaveContext,
  ToastProvider,
  useOptionalToast,
  useToast,
  useToastShown,
  type ToastInput,
} from "./toast-provider";
export {
  LiveChip,
  Timer,
  isNotUpdating,
  notUpdatingWords,
  publishLiveClock,
  publishLiveRefresh,
  useLiveFreshness,
  useLivePause,
  useSharedRefreshLate,
} from "./live";
export { Field } from "./form-field";
export { TextInput, Textarea } from "./form-text";
export { Select } from "./form-select";
export { Checkbox, Radio } from "./form-choice";
export { Switch } from "./form-switch";
export { Stepper } from "./form-stepper";
export { ErrorSummary, type ErrorSummaryItem } from "./form-error-summary";
export { Timeline, Avatar, StatusLine, type TimelineItem } from "./feed";
export { EmptyState } from "./empty-state";
export { BarList, ColumnChart, Donut, type BarListRow } from "./chart";
export {
  PhoneSheet,
  PhoneFilterFold,
  PhoneTabBar,
  PhoneListRow,
  PhoneHero,
  ScrollRow,
  PHONE_TAB_LIMIT,
  PHONE_HERO_FIGURE_LIMIT,
  type PhoneRowAction,
} from "./phone";
export { PortraitList, PortraitRail, type PortraitGroup } from "./portrait";

export { RadioGroup } from "./radio-group";
// Kit standard (lane C, from the #1118 mock-ups; Josh, 30-31 October 2026).
export { ShowMoreRow, SHOW_MORE_MIN_HIDDEN, foldHidden, foldLimit } from "./show-more-row";
export { SearchField, type SearchFieldProps } from "./search-field";
export { TimePresets, timePresetClockText } from "./time-presets";
export { DayPresets } from "./day-presets";
export { phoneRows } from "./phone-rows";
export { ConfirmHost, hasConfirmHost, requestConfirm, type ConfirmRequest } from "./confirm-dialog";
export {
  DATE_FIELD_ERROR,
  DateField,
  DateTimeField,
  isoDateAsTyped,
  parseTypedDate,
  parseTypedTime,
  TIME_FIELD_ERROR,
  timeTextWrong,
  TimeField,
  type DateFieldProps,
} from "./date-field";
export { ListPicker, type ListPickerOption, type ListPickerProps } from "./list-picker";
// Plan item 2j (Josh, 3 Nov 2026): a figure borrowed from its owning page links there, and one
// that ignores the chosen service says "Network-wide" (scope from ward-figure-scope.ts, owners from ward-page-owners.ts).
export { FigureLink, figureLinkName, type FigureOwner } from "./figure-link";
export { NETWORK_WIDE, ScopeNote } from "./figure-scope";
// Shared design parts (D-192, 13 Nov 2026): the full-screen frame that keeps the synthetic-data mark
// in view when a table or chart is enlarged. (The loading row imports the mark by its own file.)
export { FullScreenFrame, FullScreenMarkSlot } from "./full-screen-frame";
// Shared design parts (D-192): who does an action that is never yours, and the in-row Undo.
export { WhoDoesThis } from "./who-does-this";
export { RowUndo } from "./row-undo";
export { claimUndoTap } from "./undo-tap-lockout";
// The synthetic-data mark in a dialog header (the Bed meeting sheet). The loading row still imports
// it by its own file, so first paint does not load the whole kit.
export { SyntheticMark } from "./synthetic-mark";
// The tap-to-open ⓘ that replaces hover-only tips (D-224).
export { InfoTip } from "./info-tip";
export { Umrn } from "./umrn";
// One list-row anatomy: time, reserved status column, action and chevron (13 Dec 2026 audit, D-436).
export { RowEnd, RowChevron, listRowClasses } from "./list-row";
export { ignoreUnavailableActivation } from "./ignore-unavailable-activation";
