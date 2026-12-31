"use client";

import { StatusGlyph } from "@/components/wf";
import pageStyles from "./discharges-third-edition.module.css";

/* The discharge board's small shared parts, moved unchanged from `discharge-board.tsx`. */

export function RecordedDischargeMilestones({
  milestones,
  title = "Recorded discharge milestones",
}: {
  milestones: { label: string; detail: string; state: "complete" | "pending" | "blocked" }[];
  /** v10 phone sheet reads "Milestones". */
  title?: string;
}) {
  return (
    <div className={pageStyles.milestones}>
      <span className={pageStyles.sectionLabel}>{title}</span>
      <ol className={pageStyles.timeline}>
        {milestones.map((milestone) => (
          <li className={pageStyles.timelineItem} key={milestone.label} data-state={milestone.state}>
            <StatusGlyph
              tone={milestone.state === "complete" ? "success" : milestone.state === "blocked" ? "warning" : "neutral"}
              size={10}
            />
            <span className={pageStyles.timelineText}>
              <span className={pageStyles.timelineTitle}>{milestone.label}</span>
              <span className={pageStyles.secondary}>{milestone.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
