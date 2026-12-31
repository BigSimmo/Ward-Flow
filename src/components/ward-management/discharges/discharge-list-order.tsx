import { dischargeOrderLine } from "./discharge-board-model";
import pageStyles from "./discharges-third-edition.module.css";
import releaseList from "./discharge-release-list.module.css";

type OrderInput = Omit<Parameters<typeof dischargeOrderLine>[0], "view" | "allStatuses"> & { status: string };

/** Card 28 (26 Dec 2026) brings the order line back: every list prints its order. */
export function DischargeListOrder({ population, sortMode, status, highlighted }: OrderInput) {
  return (
    <span className={pageStyles.groupSub} data-testid="ward-discharge-order">
      {population === "records"
        ? "Newest first"
        : dischargeOrderLine({
            population,
            view: "list",
            // Due first orders open discharges only; people who left keep the band order.
            sortMode: status === "departed" ? "default" : sortMode,
            allStatuses: status === "all",
            highlighted,
          })}
    </span>
  );
}

/** How many of a folded group show, beside its Show more row. */
export function DischargeFoldCount({ shown, total }: { shown: number; total: number }) {
  return (
    <span className={`${pageStyles.groupSub} ${releaseList.showing}`}>
      Showing {shown} of {total}
    </span>
  );
}
