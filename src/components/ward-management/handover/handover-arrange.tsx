"use client";

// The handover sheet's Arrange control, split out of `handover-page.tsx` to keep it under the line cap.
import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button, Checkbox, Popover } from "@/components/wf";
import { DENSITY_LABEL, HANDOVER_COLUMNS, type HandoverColumnId, type HandoverDensity } from "./handover-columns";
import styles from "./handover-refined.module.css";

export function HandoverArrange({
  activeHighlights,
  chipControls,
  groupingMenu,
  sortMenu,
  densityControl,
  density,
  columnIds,
  customColumns,
  setCustomColumns,
}: {
  activeHighlights: number;
  chipControls: ReactNode;
  groupingMenu: () => ReactNode;
  sortMenu: () => ReactNode;
  densityControl: ReactNode;
  density: HandoverDensity;
  columnIds: readonly HandoverColumnId[];
  customColumns: HandoverColumnId[] | null;
  setCustomColumns: (columns: HandoverColumnId[] | null) => void;
}) {
  return (
    <Popover
      label="Arrange the sheet"
      align="end"
      trigger={(props) => (
        <Button
          {...props}
          variant="ghost"
          size="sm"
          icon={SlidersHorizontal}
          count={activeHighlights > 0 ? activeHighlights : undefined}
          className={activeHighlights > 0 ? styles.barOn : undefined}
          data-testid="ward-handover-arrange"
        >
          Arrange
        </Button>
      )}
    >
      {() => (
        <div className={styles.viewPanel}>
          {/* Audit three #59: Highlight and the grouping join Arrange, one control for the one list. */}
          <span className={styles.viewHead}>Highlight rows</span>
          <div className={styles.hlChips}>{chipControls}</div>
          {/* Audit two (#63): Group, Sort and Detail are the sheet's three arrangements, one labelled row each. */}
          <div className={styles.viewRow}>
            <span className={styles.viewLabel}>Group</span>
            {groupingMenu()}
          </div>
          <div className={styles.viewRow}>
            <span className={styles.viewLabel}>Sort</span>
            {sortMenu()}
          </div>
          <div className={styles.viewRow}>
            <span className={styles.viewLabel}>Detail</span>
            {densityControl}
          </div>
          <span className={styles.viewHead}>Columns</span>
          <div className={styles.viewCols}>
            {HANDOVER_COLUMNS.filter((column) => !column.locked).map((column) => (
              <Checkbox
                key={column.id}
                label={column.header}
                checked={columnIds.includes(column.id)}
                onChange={() => {
                  const next = columnIds.includes(column.id)
                    ? columnIds.filter((id) => id !== column.id)
                    : [...columnIds, column.id];
                  setCustomColumns(HANDOVER_COLUMNS.map((c) => c.id).filter((id) => next.includes(id)));
                }}
              />
            ))}
          </div>
          {customColumns !== null ? (
            <Button variant="ghost" size="sm" onClick={() => setCustomColumns(null)}>
              Back to {DENSITY_LABEL[density]}
            </Button>
          ) : null}
        </div>
      )}
    </Popover>
  );
}
