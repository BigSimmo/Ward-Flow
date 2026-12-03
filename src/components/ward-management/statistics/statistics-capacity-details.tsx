"use client";

import Link from "next/link";
import { ChevronRight, X } from "lucide-react";

import { Button, Icon } from "@/components/wf";
import { BED_STATE_LABELS } from "../ward-bed-states";
import type { CapacityRow } from "./statistics-capacity-chart";
import styles from "./statistics-capacity-chart.module.css";

export function StatisticsCapacityDetails({
  selected,
  onClose,
  canOpen,
}: {
  selected: CapacityRow;
  onClose: () => void;
  canOpen: (href: string) => boolean;
}) {
  return (
    <aside className={styles.inspector} aria-label="Selected capacity details" data-testid="capacity-details">
      <div className={styles.inspectorHeading}>
        <h3>{selected.name}</h3>
        <span>{selected.context}</span>
        <Button size="sm" variant="ghost" iconOnly icon={X} aria-label="Close capacity details" onClick={onClose} />
      </div>
      <dl className={styles.detailsMetrics}>
        <div>
          <dt>{BED_STATE_LABELS.ready}</dt>
          <dd>{selected.ready}</dd>
        </div>
        <div>
          <dt>{BED_STATE_LABELS.pulled}</dt>
          <dd>{selected.pulled}</dd>
        </div>
        <div>
          <dt>{BED_STATE_LABELS.closed}</dt>
          <dd>{selected.closed}</dd>
        </div>
        <div>
          <dt>{BED_STATE_LABELS.occupied}</dt>
          <dd>
            {selected.occupied}
            {selected.onLeave > 0 ? ` · ${selected.onLeave} on leave` : null}
          </dd>
        </div>
        <div>
          <dt>Total beds</dt>
          <dd>{selected.beds}</dd>
        </div>
      </dl>
      <div className={styles.wardList}>
        {selected.units.map((unit) => {
          const href = `/bedchart/statistics/ward/${encodeURIComponent(unit.id)}`;
          return canOpen(href) ? (
            <Link key={unit.id} href={href}>
              <span>{unit.name}</span>
              <strong>{unit.available} ready</strong>
              <Icon icon={ChevronRight} size={14} />
            </Link>
          ) : (
            <div key={unit.id}>
              <span>{unit.name}</span>
              <strong>{unit.available} ready</strong>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
