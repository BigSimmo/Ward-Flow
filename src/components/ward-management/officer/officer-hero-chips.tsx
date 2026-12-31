import { ArrowRight, ClipboardList } from "lucide-react";

import { HeroQuickChips } from "@/components/wf";
import styles from "./officer.module.css";

const CHIP_ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** The transport desk's hero chips, with the quiet line beside them (DA-155). */
export function OfficerHeroChips({
  nextJob,
  onCopy,
  needing,
}: {
  /** F59: a wider screen has the phone's "Next job" step too, opening the same first job. */
  nextJob: (() => void) | undefined;
  onCopy: () => void;
  /** Pulled beds with no transport booked yet, where this desk does not book; 0 says nothing. */
  needing: number;
}) {
  return (
    <div className={styles.heroTools}>
      <HeroQuickChips
        label="Transport actions"
        items={[
          ...(nextJob
            ? [
                {
                  id: "next",
                  label: "Open next",
                  icon: <ArrowRight {...CHIP_ICON} />,
                  onClick: nextJob,
                  testId: "ward-officer-open-next",
                },
              ]
            : []),
          {
            id: "copy",
            label: "Copy for handover",
            icon: <ClipboardList {...CHIP_ICON} />,
            onClick: onCopy,
            testId: "ward-officer-copy-handover",
          },
        ]}
      />
      {needing > 0 ? (
        <p className={styles.heroNeeds} data-testid="ward-officer-needs-line">
          {`${needing} pulled ${needing === 1 ? "bed has" : "beds have"} no transport booked yet · the sending ED, ward or team books`}
        </p>
      ) : null}
    </div>
  );
}
